import { NextResponse } from "next/server";
import { embedText, formatVectorLiteral } from "@/lib/ai/gemini";
import {
  factCheckQuestionAgainstDoctrine,
  type ExtractedQuestion,
} from "@/lib/ai/question-pipeline";
import {
  QUESTION_SELECT_COLUMNS,
  fetchTriageSnapshot,
} from "@/lib/ingestion/triage-data";
import { requireAdminUser } from "@/lib/supabase/auth-guard";
import type {
  Json,
  Question,
  QuestionStatus,
  QuestionType,
  SuggestedRewrite,
} from "@/types/database";

export const maxDuration = 120;

const DOCTRINE_MATCH_THRESHOLD = 0.35;

function parseOptionsInput(
  type: QuestionType,
  options: unknown,
): string[] | null {
  if (type !== "mcq" || !Array.isArray(options)) {
    return null;
  }
  const cleaned = options
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0);
  return cleaned.length > 0 ? cleaned : null;
}

async function runFactCheckForQuestion(
  supabase: ReturnType<typeof import("@/lib/supabase/admin").createAdminClient>,
  question: Pick<
    Question,
    | "id"
    | "type"
    | "prompt"
    | "options"
    | "model_answer"
    | "max_marks"
    | "source_reference"
  >,
) {
  const options = Array.isArray(question.options)
    ? question.options.filter((v): v is string => typeof v === "string")
    : null;

  const embeddingInput = [
    question.prompt,
    options ? options.join(" | ") : "",
    question.model_answer,
  ]
    .filter(Boolean)
    .join("\n");

  const embedding = await embedText(embeddingInput);
  const vectorLiteral = formatVectorLiteral(embedding);

  const { data: chunks, error: chunkError } = await supabase.rpc(
    "match_doctrine_chunks",
    {
      query_embedding: vectorLiteral,
      match_threshold: DOCTRINE_MATCH_THRESHOLD,
      match_count: 5,
      filter_category: null,
    },
  );

  if (chunkError) {
    throw new Error(`Doctrine chunk retrieval failed: ${chunkError.message}`);
  }

  const extractedShape: ExtractedQuestion = {
    type: question.type,
    prompt: question.prompt,
    options,
    model_answer: question.model_answer,
    max_marks: question.max_marks,
    source_reference: question.source_reference,
  };

  const factCheck = await factCheckQuestionAgainstDoctrine(
    extractedShape,
    chunks ?? [],
  );

  return {
    embeddingLiteral: vectorLiteral,
    factCheck,
  };
}

export async function GET() {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const snapshot = await fetchTriageSnapshot(auth.adminSupabase);
    return NextResponse.json(snapshot);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load triage queue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

interface TriageActionBody {
  action?: unknown;
  questionId?: unknown;
  resolution?: unknown;
  verify?: unknown;
  updates?: {
    type?: unknown;
    prompt?: unknown;
    options?: unknown;
    model_answer?: unknown;
    max_marks?: unknown;
    source_reference?: unknown;
  };
}

export async function POST(request: Request) {
  const auth = await requireAdminUser();
  if (!auth.ok) {
    return auth.response;
  }
  const supabase = auth.adminSupabase;

  let body: TriageActionBody;
  try {
    body = (await request.json()) as TriageActionBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action : "";
  const questionId =
    typeof body.questionId === "string" ? body.questionId.trim() : "";

  if (!questionId) {
    return NextResponse.json(
      { error: "Missing questionId." },
      { status: 400 },
    );
  }

  const { data: question, error: fetchError } = await supabase
    .from("questions")
    .select(QUESTION_SELECT_COLUMNS)
    .eq("id", questionId)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }
  if (!question) {
    return NextResponse.json(
      { error: "Question not found." },
      { status: 404 },
    );
  }

  if (action === "archive") {
    const { error } = await supabase
      .from("questions")
      .update({ status: "archived" })
      .eq("id", questionId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "accept_rewrite") {
    const rw = question.suggested_rewrite as SuggestedRewrite | null;
    if (!rw || !rw.prompt || !rw.model_answer) {
      return NextResponse.json(
        { error: "No suggested_rewrite available on this question." },
        { status: 400 },
      );
    }

    const nextOptions =
      question.type === "mcq"
        ? parseOptionsInput("mcq", rw.options)
        : null;
    const embedding = await embedText(
      [rw.prompt, nextOptions ? nextOptions.join(" | ") : "", rw.model_answer]
        .filter(Boolean)
        .join("\n"),
    );

    const { error } = await supabase
      .from("questions")
      .update({
        prompt: rw.prompt.trim(),
        options: nextOptions as Json,
        model_answer: rw.model_answer.trim(),
        max_marks: Math.max(1, Math.round(rw.max_marks || question.max_marks)),
        source_reference:
          rw.source_reference?.trim() || question.source_reference,
        suggested_rewrite: null,
        status: "verified",
        embedding: formatVectorLiteral(embedding),
      })
      .eq("id", questionId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "update_question") {
    const u = body.updates ?? {};
    const nextType: QuestionType =
      u.type === "mcq" || u.type === "fill_gap" || u.type === "short_answer"
        ? u.type
        : question.type;
    const nextPrompt =
      typeof u.prompt === "string" && u.prompt.trim()
        ? u.prompt.trim()
        : question.prompt;
    const nextAnswer =
      typeof u.model_answer === "string" && u.model_answer.trim()
        ? u.model_answer.trim()
        : question.model_answer;
    const nextOptions = parseOptionsInput(
      nextType,
      u.options !== undefined ? u.options : question.options,
    );
    const nextMarks =
      typeof u.max_marks === "number" && Number.isFinite(u.max_marks)
        ? Math.max(1, Math.round(u.max_marks))
        : question.max_marks;
    const nextRef =
      typeof u.source_reference === "string"
        ? u.source_reference.trim()
        : question.source_reference;

    const embedding = await embedText(
      [nextPrompt, nextOptions ? nextOptions.join(" | ") : "", nextAnswer]
        .filter(Boolean)
        .join("\n"),
    );

    const nextStatus: QuestionStatus =
      body.verify === true ? "verified" : question.status;

    const { error } = await supabase
      .from("questions")
      .update({
        type: nextType,
        prompt: nextPrompt,
        options: nextOptions as Json,
        model_answer: nextAnswer,
        max_marks: nextMarks,
        source_reference: nextRef,
        suggested_rewrite:
          nextStatus === "verified" ? null : question.suggested_rewrite,
        status: nextStatus,
        embedding: formatVectorLiteral(embedding),
      })
      .eq("id", questionId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "recheck") {
    try {
      const { embeddingLiteral, factCheck } = await runFactCheckForQuestion(
        supabase,
        question,
      );

      const { error } = await supabase
        .from("questions")
        .update({
          source_doc_id: factCheck.source_doc_id,
          source_reference: factCheck.source_reference,
          status: factCheck.status,
          fact_check_notes: factCheck.fact_check_notes,
          suggested_rewrite: factCheck.suggested_rewrite as Json,
          fact_check_citations: factCheck.citations as Json,
          embedding: embeddingLiteral,
        })
        .eq("id", questionId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, status: factCheck.status });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Fact-check failed.";
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  if (action === "resolve_duplicate") {
    const resolution =
      typeof body.resolution === "string" ? body.resolution : "";

    if (resolution === "keep_existing") {
      const { error } = await supabase
        .from("questions")
        .update({ status: "archived" })
        .eq("id", questionId);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (resolution === "keep_incoming") {
      if (question.duplicate_of_id) {
        await supabase
          .from("questions")
          .update({ status: "archived" })
          .eq("id", question.duplicate_of_id);
      }

      const { embeddingLiteral, factCheck } = await runFactCheckForQuestion(
        supabase,
        question,
      );

      const { error } = await supabase
        .from("questions")
        .update({
          duplicate_of_id: null,
          duplicate_similarity: null,
          source_doc_id: factCheck.source_doc_id,
          source_reference: factCheck.source_reference,
          status: factCheck.status,
          fact_check_notes: factCheck.fact_check_notes,
          suggested_rewrite: factCheck.suggested_rewrite as Json,
          fact_check_citations: factCheck.citations as Json,
          embedding: embeddingLiteral,
        })
        .eq("id", questionId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, status: factCheck.status });
    }

    if (resolution === "keep_both") {
      const { embeddingLiteral, factCheck } = await runFactCheckForQuestion(
        supabase,
        question,
      );

      const { error } = await supabase
        .from("questions")
        .update({
          duplicate_of_id: null,
          duplicate_similarity: null,
          source_doc_id: factCheck.source_doc_id,
          source_reference: factCheck.source_reference,
          status: factCheck.status,
          fact_check_notes: factCheck.fact_check_notes,
          suggested_rewrite: factCheck.suggested_rewrite as Json,
          fact_check_citations: factCheck.citations as Json,
          embedding: embeddingLiteral,
        })
        .eq("id", questionId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, status: factCheck.status });
    }

    if (resolution === "merge") {
      if (!question.duplicate_of_id) {
        return NextResponse.json(
          { error: "Cannot merge: no linked existing question." },
          { status: 400 },
        );
      }

      const u = body.updates ?? {};
      const nextType: QuestionType =
        u.type === "mcq" || u.type === "fill_gap" || u.type === "short_answer"
          ? u.type
          : question.type;
      const nextPrompt =
        typeof u.prompt === "string" && u.prompt.trim()
          ? u.prompt.trim()
          : question.prompt;
      const nextAnswer =
        typeof u.model_answer === "string" && u.model_answer.trim()
          ? u.model_answer.trim()
          : question.model_answer;
      const nextOptions = parseOptionsInput(nextType, u.options);
      const nextMarks =
        typeof u.max_marks === "number" && Number.isFinite(u.max_marks)
          ? Math.max(1, Math.round(u.max_marks))
          : question.max_marks;
      const nextRef =
        typeof u.source_reference === "string"
          ? u.source_reference.trim()
          : question.source_reference;

      const embedding = await embedText(
        [nextPrompt, nextOptions ? nextOptions.join(" | ") : "", nextAnswer]
          .filter(Boolean)
          .join("\n"),
      );

      const { error: updateExistingError } = await supabase
        .from("questions")
        .update({
          type: nextType,
          prompt: nextPrompt,
          options: nextOptions as Json,
          model_answer: nextAnswer,
          max_marks: nextMarks,
          source_reference: nextRef,
          embedding: formatVectorLiteral(embedding),
        })
        .eq("id", question.duplicate_of_id);

      if (updateExistingError) {
        return NextResponse.json(
          { error: updateExistingError.message },
          { status: 500 },
        );
      }

      const { error: archiveIncomingError } = await supabase
        .from("questions")
        .update({ status: "archived" })
        .eq("id", questionId);

      if (archiveIncomingError) {
        return NextResponse.json(
          { error: archiveIncomingError.message },
          { status: 500 },
        );
      }

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { error: `Unknown duplicate resolution: ${resolution}` },
      { status: 400 },
    );
  }

  return NextResponse.json(
    { error: `Unknown triage action: ${action}` },
    { status: 400 },
  );
}
