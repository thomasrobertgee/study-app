import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/supabase/auth-guard";
import type { Json, QuestionType } from "@/types/database";

export interface ExamQuestionItem {
  id: string;
  block: 1 | 2;
  type: QuestionType;
  prompt: string;
  options: string[] | null;
  max_marks: number;
  source_doc_id: string | null;
  doc_title: string;
  doc_category: string;
  source_reference: string;
}

interface GenerateExamBody {
  totalQuestions?: unknown;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sanitizeOptions(raw: Json | null): string[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const cleaned = raw.filter((v): v is string => typeof v === "string");
  return cleaned.length > 0 ? cleaned : null;
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth.response;
  }
  const { supabase } = auth;

  let body: GenerateExamBody = {};
  try {
    body = (await request.json()) as GenerateExamBody;
  } catch {
    body = {};
  }

  const requestedTotal =
    typeof body.totalQuestions === "number" &&
    Number.isFinite(body.totalQuestions)
      ? Math.min(60, Math.max(6, Math.round(body.totalQuestions)))
      : 30;

  const [questionsRes, docsRes] = await Promise.all([
    supabase
      .from("questions")
      .select(
        "id, type, prompt, options, max_marks, source_doc_id, source_reference",
      )
      .eq("status", "verified"),
    supabase.from("doctrine_docs").select("id, title, category"),
  ]);

  if (questionsRes.error) {
    return NextResponse.json(
      { error: questionsRes.error.message },
      { status: 500 },
    );
  }
  if (docsRes.error) {
    return NextResponse.json({ error: docsRes.error.message }, { status: 500 });
  }

  const allVerified = questionsRes.data ?? [];
  if (allVerified.length === 0) {
    return NextResponse.json(
      {
        error:
          "No verified questions available. Verify questions in Ingestion & Triage first.",
      },
      { status: 422 },
    );
  }

  const docMap = new Map(
    (docsRes.data ?? []).map((doc) => [doc.id, doc]),
  );

  const targetCount = Math.min(requestedTotal, allVerified.length);
  const mcqs = shuffle(allVerified.filter((q) => q.type === "mcq"));
  const fillGaps = shuffle(allVerified.filter((q) => q.type === "fill_gap"));
  const shortAnswers = shuffle(
    allVerified.filter((q) => q.type === "short_answer"),
  );

  const wantMcq = Math.round(targetCount * 0.4);
  const wantFill = Math.round(targetCount * 0.25);
  const wantShort = Math.max(0, targetCount - wantMcq - wantFill);

  const pickedMcq = mcqs.slice(0, wantMcq);
  const pickedFill = fillGaps.slice(0, wantFill);
  const pickedShort = shortAnswers.slice(0, wantShort);

  const selectedIds = new Set([
    ...pickedMcq.map((q) => q.id),
    ...pickedFill.map((q) => q.id),
    ...pickedShort.map((q) => q.id),
  ]);

  const combined = [...pickedMcq, ...pickedFill, ...pickedShort];
  if (combined.length < targetCount) {
    const leftovers = shuffle(
      allVerified.filter((q) => !selectedIds.has(q.id)),
    );
    combined.push(...leftovers.slice(0, targetCount - combined.length));
  }

  // Distribute question types evenly across Block 1 and Block 2
  const sortedByType = [
    ...combined.filter((q) => q.type === "mcq"),
    ...combined.filter((q) => q.type === "fill_gap"),
    ...combined.filter((q) => q.type === "short_answer"),
  ];

  const block1Rows: typeof sortedByType = [];
  const block2Rows: typeof sortedByType = [];
  sortedByType.forEach((row, idx) => {
    if (idx % 2 === 0) {
      block1Rows.push(row);
    } else {
      block2Rows.push(row);
    }
  });

  const toExamItem = (
    row: (typeof sortedByType)[number],
    block: 1 | 2,
  ): ExamQuestionItem => {
    const doc = row.source_doc_id ? docMap.get(row.source_doc_id) : undefined;
    return {
      id: row.id,
      block,
      type: row.type,
      prompt: row.prompt,
      options: row.type === "mcq" ? sanitizeOptions(row.options) : null,
      max_marks: row.max_marks,
      source_doc_id: row.source_doc_id,
      doc_title: doc?.title ?? "General / Unlinked Doctrine",
      doc_category: doc?.category ?? "General",
      source_reference: row.source_reference,
    };
  };

  const block1 = block1Rows.map((row) => toExamItem(row, 1));
  const block2 = block2Rows.map((row) => toExamItem(row, 2));

  return NextResponse.json({
    totalQuestions: block1.length + block2.length,
    totalMarks: [...block1, ...block2].reduce((sum, q) => sum + q.max_marks, 0),
    block1,
    block2,
  });
}
