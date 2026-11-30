import { NextResponse } from "next/server";
import {
  batchGradeShortAnswersWithFRVAssessor,
  type ExamShortAnswerInput,
} from "@/lib/ai/exam-grader";
import { checkFillGapEquivalence } from "@/lib/ai/study-assessor";
import {
  checkExactFillGap,
  checkMcqAnswer,
} from "@/lib/study/objective-grading";
import { fetchCitedDoctrineChunks } from "@/lib/study/queue";
import { requireAuthenticatedUser } from "@/lib/supabase/auth-guard";
import type { QuestionType } from "@/types/database";

export const maxDuration = 300;

const PASS_THRESHOLD_PERCENT = 70;

interface ExamAnswerSubmission {
  questionId?: unknown;
  block?: unknown;
  userAnswer?: unknown;
}

interface GradeExamBody {
  answers?: ExamAnswerSubmission[];
}

export interface GradedExamQuestionResult {
  questionId: string;
  block: 1 | 2;
  type: QuestionType;
  prompt: string;
  userAnswer: string;
  modelAnswer: string;
  scoreAwarded: number;
  maxMarks: number;
  pointsHit: string[];
  pointsMissed: string[];
  blindSpotTags: string[];
  feedback: string;
  docTitle: string;
  docCategory: string;
  sourceReference: string;
}

export interface DocumentScoreBreakdown {
  docKey: string;
  docTitle: string;
  docCategory: string;
  questionCount: number;
  scoreAwarded: number;
  maxMarks: number;
  percentage: number;
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth.response;
  }
  const { supabase, userId } = auth;

  let body: GradeExamBody;
  try {
    body = (await request.json()) as GradeExamBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawAnswers = Array.isArray(body.answers) ? body.answers : [];
  if (rawAnswers.length === 0) {
    return NextResponse.json(
      { error: "No exam questions submitted." },
      { status: 400 },
    );
  }

  const normalizedEntries = rawAnswers
    .map((entry) => ({
      questionId:
        typeof entry.questionId === "string" ? entry.questionId.trim() : "",
      block: (entry.block === 2 ? 2 : 1) as 1 | 2,
      userAnswer:
        typeof entry.userAnswer === "string" ? entry.userAnswer.trim() : "",
    }))
    .filter((entry) => entry.questionId.length > 0);

  const questionIds = Array.from(
    new Set(normalizedEntries.map((e) => e.questionId)),
  );

  const [questionsRes, docsRes] = await Promise.all([
    supabase
      .from("questions")
      .select(
        "id, type, prompt, options, model_answer, max_marks, source_doc_id, source_reference, status, fact_check_citations, exam_probability, is_trending, probability_topic"
      )
      .in("id", questionIds)
      .eq("status", "verified"),
    supabase.from("doctrine_docs").select("id, title, category"),
  ]);

  if (questionsRes.error) {
    return NextResponse.json(
      { error: questionsRes.error.message },
      { status: 500 },
    );
  }

  const questionMap = new Map(
    (questionsRes.data ?? []).map((q) => [q.id, q]),
  );
  const docMap = new Map(
    (docsRes.data ?? []).map((d) => [d.id, d]),
  );

  // Prepare batch short-answer inputs for gemini-3.5-flash-lite in parallel
  const shortAnswerEntries = normalizedEntries.flatMap((entry) => {
    const q = questionMap.get(entry.questionId);
    if (!q || q.type !== "short_answer" || !entry.userAnswer) {
      return [];
    }
    return [{ entry, q }];
  });

  const shortAnswerInputs: ExamShortAnswerInput[] = await Promise.all(
    shortAnswerEntries.map(async ({ entry, q }) => {
      const chunks = await fetchCitedDoctrineChunks(supabase, q);
      const doctrineContext = chunks
        .map((c) => `[${c.doc_title}, p. ${c.page_number}] ${c.content}`)
        .join("\n\n");

      return {
        questionId: q.id,
        prompt: q.prompt,
        modelAnswer: q.model_answer,
        maxMarks: q.max_marks,
        userAnswer: entry.userAnswer,
        doctrineContext,
      };
    }),
  );

  const shortGradeMap =
    await batchGradeShortAnswersWithFRVAssessor(shortAnswerInputs);

  const results: GradedExamQuestionResult[] = [];
  const attemptInserts: Array<{
    user_id: string;
    question_id: string;
    user_answer: string;
    score_awarded: number;
    max_marks: number;
    confidence: "confident";
    ai_feedback: string;
    blind_spot_tags: string[];
  }> = [];

  for (const entry of normalizedEntries) {
    const q = questionMap.get(entry.questionId);
    if (!q) {
      continue;
    }

    const doc = q.source_doc_id ? docMap.get(q.source_doc_id) : undefined;
    const docTitle = doc?.title ?? "General / Unlinked Doctrine";
    const docCategory = doc?.category ?? "General";
    const options = Array.isArray(q.options)
      ? q.options.filter((v): v is string => typeof v === "string")
      : null;

    let scoreAwarded = 0;
    let pointsHit: string[] = [];
    let pointsMissed: string[] = [];
    let blindSpotTags: string[] = [];
    let feedback = "";

    if (!entry.userAnswer) {
      scoreAwarded = 0;
      pointsMissed = ["Unanswered"];
      feedback = "No response submitted before timer expiry.";
    } else if (q.type === "mcq") {
      const correct = checkMcqAnswer(entry.userAnswer, q.model_answer, options);
      scoreAwarded = correct ? q.max_marks : 0;
      pointsHit = correct ? [q.model_answer] : [];
      pointsMissed = correct ? [] : [`Expected: ${q.model_answer}`];
      feedback = correct
        ? "Correct selection."
        : `Incorrect. Correct answer: ${q.model_answer}`;
    } else if (q.type === "fill_gap") {
      let correct = checkExactFillGap(entry.userAnswer, q.model_answer);
      let equivFeedback = "";
      if (!correct) {
        const equiv = await checkFillGapEquivalence(
          q.prompt,
          q.model_answer,
          entry.userAnswer,
        );
        correct = equiv.isCorrect;
        equivFeedback = equiv.feedback;
      }
      scoreAwarded = correct ? q.max_marks : 0;
      pointsHit = correct ? [q.model_answer] : [];
      pointsMissed = correct ? [] : [`Expected: ${q.model_answer}`];
      feedback =
        equivFeedback ||
        (correct ? "Correct." : `Expected: ${q.model_answer}`);
    } else {
      const graded = shortGradeMap.get(q.id);
      if (graded) {
        scoreAwarded = graded.scoreAwarded;
        pointsHit = graded.pointsHit;
        pointsMissed = graded.pointsMissed;
        blindSpotTags = graded.blindSpotTags;
        feedback = graded.feedback;
      }
    }

    results.push({
      questionId: q.id,
      block: entry.block,
      type: q.type,
      prompt: q.prompt,
      userAnswer: entry.userAnswer,
      modelAnswer: q.model_answer,
      scoreAwarded,
      maxMarks: q.max_marks,
      pointsHit,
      pointsMissed,
      blindSpotTags,
      feedback,
      docTitle,
      docCategory,
      sourceReference: q.source_reference,
    });

    if (entry.userAnswer) {
      attemptInserts.push({
        user_id: userId,
        question_id: q.id,
        user_answer: entry.userAnswer,
        score_awarded: scoreAwarded,
        max_marks: q.max_marks,
        confidence: "confident",
        ai_feedback: feedback,
        blind_spot_tags: blindSpotTags,
      });
    }
  }

  if (attemptInserts.length > 0) {
    await supabase.from("study_attempts").insert(attemptInserts);
  }

  const totalAwarded = results.reduce((sum, r) => sum + r.scoreAwarded, 0);
  const totalMarks = results.reduce((sum, r) => sum + r.maxMarks, 0);
  const overallPercentage =
    totalMarks > 0 ? Math.round((totalAwarded / totalMarks) * 1000) / 10 : 0;

  const blockStats = (blockNum: 1 | 2) => {
    const items = results.filter((r) => r.block === blockNum);
    const awarded = items.reduce((s, r) => s + r.scoreAwarded, 0);
    const max = items.reduce((s, r) => s + r.maxMarks, 0);
    return {
      questionCount: items.length,
      scoreAwarded: awarded,
      maxMarks: max,
      percentage: max > 0 ? Math.round((awarded / max) * 1000) / 10 : 0,
    };
  };

  // Per-document breakdown sorted weakest first
  const docMapAgg = new Map<string, DocumentScoreBreakdown>();
  for (const r of results) {
    const key = `${r.docCategory}::${r.docTitle}`;
    const existing = docMapAgg.get(key) ?? {
      docKey: key,
      docTitle: r.docTitle,
      docCategory: r.docCategory,
      questionCount: 0,
      scoreAwarded: 0,
      maxMarks: 0,
      percentage: 0,
    };
    existing.questionCount += 1;
    existing.scoreAwarded += r.scoreAwarded;
    existing.maxMarks += r.maxMarks;
    docMapAgg.set(key, existing);
  }

  const documentBreakdown = Array.from(docMapAgg.values())
    .map((doc) => ({
      ...doc,
      percentage:
        doc.maxMarks > 0
          ? Math.round((doc.scoreAwarded / doc.maxMarks) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => a.percentage - b.percentage);

  return NextResponse.json({
    passed: overallPercentage >= PASS_THRESHOLD_PERCENT,
    passThreshold: PASS_THRESHOLD_PERCENT,
    overallPercentage,
    scoreAwarded: totalAwarded,
    maxMarks: totalMarks,
    block1: blockStats(1),
    block2: blockStats(2),
    documentBreakdown,
    results,
  });
}
