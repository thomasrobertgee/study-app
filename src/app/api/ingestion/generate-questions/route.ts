import { NextResponse } from "next/server";
import { embedText, formatVectorLiteral } from "@/lib/ai/gemini";
import { generateGapFillerQuestionsFromChunks } from "@/lib/ai/question-pipeline";
import { createInitialFsrsState } from "@/lib/fsrs/scheduler";
import { requireAdminUser } from "@/lib/supabase/auth-guard";
import type { FactCheckCitation, Json } from "@/types/database";

export const maxDuration = 300;

const DUPLICATE_SIMILARITY_THRESHOLD = 0.88;

interface GenerateBody {
  docId?: unknown;
  count?: unknown;
}

export async function POST(request: Request) {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return auth.response;
  }
  const supabase = auth.adminSupabase;

  let body: GenerateBody;
  try {
    body = (await request.json()) as GenerateBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const docId = typeof body.docId === "string" ? body.docId.trim() : "";
  if (!docId) {
    return NextResponse.json({ error: "Missing docId." }, { status: 400 });
  }

  const requestedCount =
    typeof body.count === "number" && Number.isFinite(body.count)
      ? Math.min(10, Math.max(5, Math.round(body.count)))
      : 8;

  const [docRes, chunksRes, existingQuestionsRes] = await Promise.all([
    supabase
      .from("doctrine_docs")
      .select("id, title, category")
      .eq("id", docId)
      .maybeSingle(),
    supabase
      .from("doctrine_chunks")
      .select("id, page_number, content")
      .eq("doc_id", docId)
      .order("page_number", { ascending: true }),
    supabase
      .from("questions")
      .select("id, fact_check_citations, source_reference")
      .eq("source_doc_id", docId)
      .neq("status", "archived"),
  ]);

  if (docRes.error) {
    return NextResponse.json({ error: docRes.error.message }, { status: 500 });
  }
  if (!docRes.data) {
    return NextResponse.json(
      { error: "Doctrine document not found." },
      { status: 404 },
    );
  }
  if (chunksRes.error) {
    return NextResponse.json(
      { error: chunksRes.error.message },
      { status: 500 },
    );
  }

  const allChunks = chunksRes.data ?? [];
  if (allChunks.length === 0) {
    return NextResponse.json(
      { error: "This document has no indexed chunks to generate from." },
      { status: 422 },
    );
  }

  // Score existing coverage per chunk & per page so we target under-tested sections
  const chunkCoverage = new Map<string, number>();
  const pageCoverage = new Map<number, number>();

  for (const q of existingQuestionsRes.data ?? []) {
    const citations = Array.isArray(q.fact_check_citations)
      ? (q.fact_check_citations as unknown as FactCheckCitation[])
      : [];
    for (const cit of citations) {
      if (typeof cit?.chunk_id === "string") {
        chunkCoverage.set(
          cit.chunk_id,
          (chunkCoverage.get(cit.chunk_id) ?? 0) + 1,
        );
      }
      if (typeof cit?.page_number === "number") {
        pageCoverage.set(
          cit.page_number,
          (pageCoverage.get(cit.page_number) ?? 0) + 1,
        );
      }
    }

    const pageMatch = q.source_reference.match(/\bp\.?\s*(\d+)/i);
    if (pageMatch) {
      const p = Number(pageMatch[1]);
      pageCoverage.set(p, (pageCoverage.get(p) ?? 0) + 1);
    }
  }

  // Sort chunks by lowest coverage first, keeping document order as tie-breaker
  const rankedChunks = [...allChunks].sort((a, b) => {
    const scoreA =
      (chunkCoverage.get(a.id) ?? 0) * 10 +
      (pageCoverage.get(a.page_number) ?? 0);
    const scoreB =
      (chunkCoverage.get(b.id) ?? 0) * 10 +
      (pageCoverage.get(b.page_number) ?? 0);
    if (scoreA !== scoreB) {
      return scoreA - scoreB;
    }
    return a.page_number - b.page_number;
  });

  // Sample up to 6 under-tested chunks spread across the lowest-covered pool
  const selectedChunks = rankedChunks.slice(0, Math.min(6, rankedChunks.length));

  let generated;
  try {
    generated = await generateGapFillerQuestionsFromChunks({
      docTitle: docRes.data.title,
      docCategory: docRes.data.category,
      chunks: selectedChunks,
      count: requestedCount,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate questions.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  if (generated.length === 0) {
    return NextResponse.json(
      { error: "No questions were generated from the selected chunks." },
      { status: 422 },
    );
  }

  let queuedForTriage = 0;
  let duplicateFlagged = 0;

  for (const item of generated) {
    const sourceChunk = selectedChunks[item.source_chunk_index] ?? selectedChunks[0];
    const embedding = await embedText(
      [
        item.prompt,
        item.options ? item.options.join(" | ") : "",
        item.model_answer,
      ]
        .filter(Boolean)
        .join("\n"),
    );
    const vectorLiteral = formatVectorLiteral(embedding);

    const { data: dupMatches, error: dupError } = await supabase.rpc(
      "match_questions",
      {
        query_embedding: vectorLiteral,
        match_threshold: DUPLICATE_SIMILARITY_THRESHOLD,
        match_count: 1,
        exclude_statuses: ["archived"],
      },
    );

    if (dupError) {
      return NextResponse.json({ error: dupError.message }, { status: 500 });
    }

    const closest = dupMatches?.[0] ?? null;
    const isDuplicate =
      closest !== null && closest.similarity > DUPLICATE_SIMILARITY_THRESHOLD;

    const citations: FactCheckCitation[] = [
      {
        chunk_id: sourceChunk.id,
        doc_id: docRes.data.id,
        doc_title: docRes.data.title,
        doc_category: docRes.data.category,
        page_number: sourceChunk.page_number,
        excerpt:
          sourceChunk.content.length > 600
            ? `${sourceChunk.content.slice(0, 600)}…`
            : sourceChunk.content,
        similarity: 1,
      },
    ];

    const { error: insertError } = await supabase.from("questions").insert({
      type: item.type,
      prompt: item.prompt,
      options: item.options as Json,
      model_answer: item.model_answer,
      max_marks: item.max_marks,
      source_doc_id: docRes.data.id,
      source_reference: item.source_reference,
      status: isDuplicate ? "duplicate_review" : "unverified",
      duplicate_of_id: isDuplicate ? closest.id : null,
      duplicate_similarity: isDuplicate ? closest.similarity : null,
      fact_check_notes: isDuplicate
        ? `Generated gap-filler flagged as potential duplicate (${(closest.similarity * 100).toFixed(1)}% cosine similarity) of existing question ${closest.id}.`
        : `Generated by Coverage Gap-Filler from ${docRes.data.title} (p. ${sourceChunk.page_number}). Review and approve in Triage.`,
      fact_check_citations: citations as Json,
      embedding: vectorLiteral,
      fsrs_state: createInitialFsrsState(),
    });

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    if (isDuplicate) {
      duplicateFlagged += 1;
    } else {
      queuedForTriage += 1;
    }
  }

  return NextResponse.json({
    docTitle: docRes.data.title,
    generatedCount: generated.length,
    queuedForTriage,
    duplicateFlagged,
  });
}
