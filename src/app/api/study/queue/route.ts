import { NextResponse } from "next/server";
import { loadStudyQueue, type StudyMode } from "@/lib/study/queue";
import { requireAuthenticatedUser } from "@/lib/supabase/auth-guard";
import type { QuestionType } from "@/types/database";

function parseMode(raw: string | null): StudyMode {
  if (raw === "sprint" || raw === "leech" || raw === "daily") {
    return raw;
  }
  return "daily";
}

function parseTypeFilter(raw: string | null): "all" | QuestionType {
  if (raw === "mcq" || raw === "fill_gap" || raw === "short_answer") {
    return raw;
  }
  return "all";
}

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const mode = parseMode(searchParams.get("mode"));
  const typeFilter = parseTypeFilter(searchParams.get("type"));
  const highYieldOnly = searchParams.get("highYield") === "true";
  const includeEarly = searchParams.get("includeEarly") === "true";
  const docId = searchParams.get("docId")?.trim() || null;

  try {
    const result = await loadStudyQueue(auth.supabase, {
      userId: auth.userId,
      mode,
      typeFilter,
      highYieldOnly,
      includeEarly,
      docId,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load study queue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
