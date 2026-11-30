import { NextResponse } from "next/server";
import {
  checkFillGapEquivalence,
  generateLeechMemoryHook,
  gradeShortAnswerWithFRVAssessor,
} from "@/lib/ai/study-assessor";
import {
  formatRelativeInterval,
  getFsrsRatingLabel,
  mapObjectiveToFsrsRating,
  mapScorePercentToFsrsRating,
  Rating,
  scheduleReview,
  type Grade,
} from "@/lib/fsrs/scheduler";
import { fetchCitedDoctrineChunks } from "@/lib/study/queue";
import {
  checkExactFillGap,
  checkMcqAnswer,
} from "@/lib/study/objective-grading";
import { requireAuthenticatedUser } from "@/lib/supabase/auth-guard";
import type { ConfidenceLevel } from "@/types/database";

export const maxDuration = 120;

interface SubmitStudyBody {
  questionId?: unknown;
  mode?: unknown;
  userAnswer?: unknown;
  confidence?: unknown;
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth.response;
  }
  const { supabase, userId } = auth;

  let body: SubmitStudyBody;
  try {
    body = (await request.json()) as SubmitStudyBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const questionId =
    typeof body.questionId === "string" ? body.questionId.trim() : "";
  const userAnswer =
    typeof body.userAnswer === "string" ? body.userAnswer.trim() : "";
  const mode =
    body.mode === "daily" || body.mode === "sprint" || body.mode === "leech"
      ? body.mode
      : "daily";
  const confidence: ConfidenceLevel =
    body.confidence === "confident" ||
    body.confidence === "guessed" ||
    body.confidence === "unsure" ||
    body.confidence === "researched"
      ? body.confidence
      : "confident";

  if (!questionId) {
    return NextResponse.json(
      { error: "Missing questionId." },
      { status: 400 },
    );
  }
  if (!userAnswer) {
    return NextResponse.json(
      { error: "Please enter or select an answer before submitting." },
      { status: 400 },
    );
  }

  const [questionRes, progressRes] = await Promise.all([
    supabase
      .from("questions")
      .select(
        "id, type, prompt, options, model_answer, max_marks, source_doc_id, source_reference, status, fact_check_citations, exam_probability, is_trending, probability_topic"
      )
      .eq("id", questionId)
      .maybeSingle(),
    supabase
      .from("user_question_progress")
      .select("fsrs_state, due_date, lapse_count")
      .eq("user_id", userId)
      .eq("question_id", questionId)
      .maybeSingle(),
  ]);

  const { data: question, error: fetchError } = questionRes;
  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }
  if (progressRes.error) {
    return NextResponse.json(
      { error: progressRes.error.message },
      { status: 500 },
    );
  }
  if (!question) {
    return NextResponse.json(
      { error: "Question not found." },
      { status: 404 },
    );
  }
  if (question.status !== "verified") {
    return NextResponse.json(
      { error: "Only verified questions can be studied." },
      { status: 403 },
    );
  }

  const userProgress = progressRes.data;
  const currentFsrsState = userProgress?.fsrs_state ?? {};
  const currentLapseCount = userProgress?.lapse_count ?? 0;

  const doctrineChunks = await fetchCitedDoctrineChunks(supabase, question);
  const doctrineContext = doctrineChunks
    .map(
      (c) =>
        `[${c.doc_category} — ${c.doc_title}, p. ${c.page_number}]\n${c.content}`,
    )
    .join("\n\n");

  const isLeech = mode === "leech" || currentLapseCount >= 3;
  const options = Array.isArray(question.options)
    ? question.options.filter((v): v is string => typeof v === "string")
    : null;

  let scoreAwarded = 0;
  let isCorrect = false;
  let pointsHit: string[] = [];
  let pointsMissed: string[] = [];
  let blindSpotTags: string[] = [];
  let feedback = "";
  let memoryHook: string | null = null;
  let fsrsRating: Grade;

  if (question.type === "mcq") {
    isCorrect = checkMcqAnswer(userAnswer, question.model_answer, options);
    scoreAwarded = isCorrect ? question.max_marks : 0;
    fsrsRating = mapObjectiveToFsrsRating(isCorrect, confidence);
    pointsHit = isCorrect ? [question.model_answer] : [];
    pointsMissed = isCorrect ? [] : [`Correct option: ${question.model_answer}`];
    feedback = isCorrect
      ? confidence === "researched"
        ? "Correct (looked up in doctrine) — scheduled as Again for an unaided recall check, with no lapse penalty."
        : confidence === "guessed"
          ? "Correct answer, marked as Guessed — scheduled as Hard so it returns sooner."
          : "Correct."
      : `Incorrect. Expected: ${question.model_answer}`;

    if (isLeech) {
      memoryHook = await generateLeechMemoryHook(
        question.prompt,
        question.model_answer,
        doctrineContext,
      );
    }
  } else if (question.type === "fill_gap") {
    const exactHit = checkExactFillGap(userAnswer, question.model_answer);
    if (exactHit) {
      isCorrect = true;
      feedback =
        confidence === "researched"
          ? "Exact match (looked up in doctrine) — scheduled as Again for an unaided recall check, with no lapse penalty."
          : confidence === "guessed"
            ? "Exact match, marked as Guessed — scheduled as Hard so it returns sooner."
            : "Exact match.";
    } else {
      const equiv = await checkFillGapEquivalence(
        question.prompt,
        question.model_answer,
        userAnswer,
      );
      isCorrect = equiv.isCorrect;
      feedback =
        equiv.feedback ||
        (isCorrect
          ? "Operationally equivalent to the model answer."
          : `Expected: ${question.model_answer}`);
    }

    scoreAwarded = isCorrect ? question.max_marks : 0;
    fsrsRating = mapObjectiveToFsrsRating(isCorrect, confidence);
    pointsHit = isCorrect ? [question.model_answer] : [];
    pointsMissed = isCorrect ? [] : [`Expected gap term: ${question.model_answer}`];

    if (isLeech) {
      memoryHook = await generateLeechMemoryHook(
        question.prompt,
        question.model_answer,
        doctrineContext,
      );
    }
  } else {
    // short_answer: AI FRV Assessor grading via gemini-3.5-flash-lite
    const assessment = await gradeShortAnswerWithFRVAssessor({
      prompt: question.prompt,
      modelAnswer: question.model_answer,
      maxMarks: question.max_marks,
      userAnswer,
      doctrineContext,
      includeMemoryHook: isLeech,
    });

    scoreAwarded = assessment.score_awarded;
    pointsHit = assessment.points_hit;
    pointsMissed = assessment.points_missed;
    blindSpotTags = assessment.blind_spot_tags;
    feedback = assessment.feedback;
    memoryHook = assessment.memory_hook;

    const percentage =
      question.max_marks > 0 ? (scoreAwarded / question.max_marks) * 100 : 0;
    isCorrect = percentage >= 50;
    fsrsRating = mapScorePercentToFsrsRating(percentage);
  }

  const percentage =
    question.max_marks > 0
      ? Math.round((scoreAwarded / question.max_marks) * 100)
      : 0;

  const isResearched = confidence === "researched";
  if (isResearched) {
    fsrsRating = Rating.Again;
  }

  const now = new Date();
  const scheduled = scheduleReview(
    currentFsrsState,
    fsrsRating,
    now,
    currentLapseCount,
    { skipLapsePenalty: isResearched && isCorrect },
  );

  const [attemptRes, progressUpsertRes] = await Promise.all([
    supabase
      .from("study_attempts")
      .insert({
        user_id: userId,
        question_id: question.id,
        user_answer: userAnswer,
        score_awarded: scoreAwarded,
        max_marks: question.max_marks,
        confidence,
        ai_feedback: feedback,
        blind_spot_tags: blindSpotTags,
      })
      .select("id")
      .single(),
    supabase.from("user_question_progress").upsert(
      {
        user_id: userId,
        question_id: question.id,
        fsrs_state: scheduled.fsrs_state,
        due_date: scheduled.due_date,
        lapse_count: scheduled.lapse_count,
      },
      { onConflict: "user_id,question_id" },
    ),
  ]);

  if (attemptRes.error) {
    return NextResponse.json(
      { error: `Failed to log attempt: ${attemptRes.error.message}` },
      { status: 500 },
    );
  }
  if (progressUpsertRes.error) {
    return NextResponse.json(
      {
        error: `Failed to update user FSRS progress: ${progressUpsertRes.error.message}`,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    attemptId: attemptRes.data.id,
    isCorrect,
    scoreAwarded,
    maxMarks: question.max_marks,
    percentage,
    pointsHit,
    pointsMissed,
    blindSpotTags,
    feedback,
    memoryHook,
    modelAnswer: question.model_answer,
    sourceReference: question.source_reference,
    confidence,
    fsrs: {
      ratingLabel: getFsrsRatingLabel(fsrsRating),
      nextDueDate: scheduled.due_date,
      intervalLabel: formatRelativeInterval(scheduled.due_date, now),
      lapseCount: scheduled.lapse_count,
    },
    doctrineChunks,
  });
}
