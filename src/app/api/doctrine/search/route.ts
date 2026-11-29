import { NextResponse } from "next/server";
import { synthesizeStrictDoctrineAnswer } from "@/lib/ai/doctrine-rag";
import { embedText, formatVectorLiteral } from "@/lib/ai/gemini";
import { requireAuthenticatedUser } from "@/lib/supabase/auth-guard";

interface SearchRequestBody {
  query?: unknown;
  category?: unknown;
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
    const embedding = await embedText(query);
    const vectorLiteral = formatVectorLiteral(embedding);

    // Query ONLY doctrine_chunks via pgvector
    const { data, error } = await supabase.rpc("match_doctrine_chunks", {
      query_embedding: vectorLiteral,
      match_threshold: matchThreshold,
      match_count: matchCount,
      filter_category: category,
    });

    if (error) {
      return NextResponse.json(
        { error: `Doctrine search failed: ${error.message}` },
        { status: 500 },
      );
    }

    const chunks = data ?? [];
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
