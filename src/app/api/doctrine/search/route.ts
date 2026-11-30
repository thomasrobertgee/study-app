import { NextResponse } from "next/server";
import { synthesizeStrictDoctrineAnswer } from "@/lib/ai/doctrine-rag";
import { embedText, formatVectorLiteral } from "@/lib/ai/gemini";
import { classifyDoctrineGroup } from "@/lib/doctrine/categories";
import { requireAuthenticatedUser } from "@/lib/supabase/auth-guard";
import type { MatchDoctrineChunkRow } from "@/types/database";

interface SearchRequestBody {
  query?: unknown;
  category?: unknown;
  docId?: unknown;
  matchCount?: unknown;
  matchThreshold?: unknown;
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth.response;
  }
  const { supabase } = auth;

  let body: SearchRequestBody;
  try {
    body = (await request.json()) as SearchRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const query = typeof body.query === "string" ? body.query.trim() : "";
  if (query.length < 2) {
    return NextResponse.json(
      { error: "Search query must be at least 2 characters." },
      { status: 400 },
    );
  }

  const docId =
    typeof body.docId === "string" && body.docId.trim() !== ""
      ? body.docId.trim()
      : null;

  const category =
    typeof body.category === "string" &&
    body.category.trim() !== "" &&
    body.category.trim().toLowerCase() !== "all"
      ? body.category.trim()
      : null;

  const matchCount =
    typeof body.matchCount === "number" &&
    Number.isFinite(body.matchCount) &&
    body.matchCount >= 1 &&
    body.matchCount <= 10
      ? Math.floor(body.matchCount)
      : 5;

  const matchThreshold =
    typeof body.matchThreshold === "number" &&
    Number.isFinite(body.matchThreshold) &&
    body.matchThreshold >= 0 &&
    body.matchThreshold <= 1
      ? body.matchThreshold
      : 0.38;

  try {
    const needsDocLookup = docId !== null || category !== null;
    const [embedding, docsRes] = await Promise.all([
      embedText(query),
      needsDocLookup
        ? supabase.from("doctrine_docs").select("id, title, category")
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (docsRes.error) {
      return NextResponse.json(
        { error: `Failed to load doctrine metadata: ${docsRes.error.message}` },
        { status: 500 },
      );
    }

    const vectorLiteral = formatVectorLiteral(embedding);
    const docs = docsRes.data ?? [];
    let chunks: MatchDoctrineChunkRow[] = [];

    if (docId) {
      const { data, error } = await supabase.rpc("match_doctrine_chunks", {
        query_embedding: vectorLiteral,
        match_threshold: Math.min(matchThreshold, 0.2),
        match_count: 40,
        filter_category: null,
      });

      if (error) {
        return NextResponse.json(
          { error: `Doctrine search failed: ${error.message}` },
          { status: 500 },
        );
      }

      chunks = (data ?? [])
        .filter((chunk) => chunk.doc_id === docId)
        .slice(0, matchCount);

      if (chunks.length === 0) {
        const targetDoc = docs.find((d) => d.id === docId);
        const { data: fallbackRows, error: fallbackError } = await supabase
          .from("doctrine_chunks")
          .select("id, doc_id, page_number, content")
          .eq("doc_id", docId)
          .order("page_number", { ascending: true })
          .limit(matchCount);

        if (fallbackError) {
          return NextResponse.json(
            { error: `Doctrine fallback failed: ${fallbackError.message}` },
            { status: 500 },
          );
        }

        chunks = (fallbackRows ?? []).map((row) => ({
          id: row.id,
          doc_id: row.doc_id,
          doc_title: targetDoc?.title ?? "Official Doctrine",
          doc_category: targetDoc?.category ?? "Doctrine",
          page_number: row.page_number,
          content: row.content,
          similarity: 0.5,
        }));
      }
    } else if (category) {
      const lowerCategory = category.toLowerCase();
      const allowedDocIds = new Set(
        docs
          .filter(
            (doc) =>
              classifyDoctrineGroup(doc) === category ||
              doc.category.toLowerCase() === lowerCategory,
          )
          .map((doc) => doc.id),
      );

      if (allowedDocIds.size > 0) {
        const { data, error } = await supabase.rpc("match_doctrine_chunks", {
          query_embedding: vectorLiteral,
          match_threshold: matchThreshold,
          match_count: Math.max(matchCount * 6, 30),
          filter_category: null,
        });

        if (error) {
          return NextResponse.json(
            { error: `Doctrine search failed: ${error.message}` },
            { status: 500 },
          );
        }

        chunks = (data ?? [])
          .filter((chunk) => allowedDocIds.has(chunk.doc_id))
          .slice(0, matchCount);
      }
    } else {
      const { data, error } = await supabase.rpc("match_doctrine_chunks", {
        query_embedding: vectorLiteral,
        match_threshold: matchThreshold,
        match_count: matchCount,
        filter_category: null,
      });

      if (error) {
        return NextResponse.json(
          { error: `Doctrine search failed: ${error.message}` },
          { status: 500 },
        );
      }

      chunks = data ?? [];
    }

    const synthesis = await synthesizeStrictDoctrineAnswer(query, chunks);

    return NextResponse.json({
      synthesis,
      results: chunks,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to run strict doctrine RAG.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
