import { Type, type Schema } from "@google/genai";
import { getFastRagModel, getGeminiClient } from "@/lib/ai/gemini";

export interface ExamShortAnswerInput {
  questionId: string;
  prompt: string;
  modelAnswer: string;
  maxMarks: number;
  userAnswer: string;
  doctrineContext: string;
}

export interface ExamShortAnswerGrade {
  questionId: string;
  scoreAwarded: number;
  pointsHit: string[];
  pointsMissed: string[];
  blindSpotTags: string[];
  feedback: string;
}

const BATCH_EXAM_GRADE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    grades: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question_id: { type: Type.STRING },
          score_awarded: {
            type: Type.NUMBER,
            description:
              "Marks awarded from 0 up to the question's max_marks (0.5 increments allowed).",
          },
          points_hit: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          points_missed: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          blind_spot_tags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          feedback: { type: Type.STRING },
        },
        required: [
          "question_id",
          "score_awarded",
          "points_hit",
          "points_missed",
          "blind_spot_tags",
          "feedback",
        ],
      },
    },
  },
  required: ["grades"],
};

function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

function cleanList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

export async function batchGradeShortAnswersWithFRVAssessor(
  items: ExamShortAnswerInput[],
): Promise<Map<string, ExamShortAnswerGrade>> {
  const resultMap = new Map<string, ExamShortAnswerGrade>();
  if (items.length === 0) {
    return resultMap;
  }

  const ai = getGeminiClient();
  const model = getFastRagModel();
  const BATCH_SIZE = 6;

  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE);
    const inputById = new Map(batch.map((item) => [item.questionId, item]));

    const formattedItems = batch
      .map((item, idx) => {
        const trimmedDoctrine = item.doctrineContext.trim().slice(0, 2000);
        return [
          `[ITEM ${idx + 1}] question_id: ${item.questionId} | max_marks: ${item.maxMarks}`,
          `Prompt: ${item.prompt}`,
          `Model Answer: ${item.modelAnswer}`,
          trimmedDoctrine ? `Doctrine Context: ${trimmedDoctrine}` : null,
          `Candidate Answer: ${item.userAnswer}`,
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n===\n\n");

    const response = await ai.models.generateContent({
      model,
      contents: [
        "You are an experienced Fire Rescue Victoria (FRV) Station Officer Stage 1 Written Exam Assessor batch-grading completed short-answer responses.",
        "Grade each item strictly on operational intent, safety controls, command priorities, and competent practical understanding rather than word-perfect matching.",
        "Return one grade object per question_id with exact question_id preserved.",
        "",
        formattedItems,
      ].join("\n"),
      config: {
        responseMimeType: "application/json",
        responseSchema: BATCH_EXAM_GRADE_SCHEMA,
        temperature: 0.15,
        maxOutputTokens: 2048,
      },
    });

    const jsonText = response.text?.trim();
    if (!jsonText) {
      continue;
    }

    const parsed = JSON.parse(jsonText) as {
      grades?: Array<Record<string, unknown>>;
    };

    for (const raw of parsed.grades ?? []) {
      const qId =
        typeof raw.question_id === "string" ? raw.question_id.trim() : "";
      const original = inputById.get(qId);
      if (!original) {
        continue;
      }

      const rawScore =
        typeof raw.score_awarded === "number" &&
        Number.isFinite(raw.score_awarded)
          ? raw.score_awarded
          : 0;
      const clampedScore = Math.min(
        original.maxMarks,
        Math.max(0, roundToHalf(rawScore)),
      );

      resultMap.set(qId, {
        questionId: qId,
        scoreAwarded: clampedScore,
        pointsHit: cleanList(raw.points_hit),
        pointsMissed: cleanList(raw.points_missed),
        blindSpotTags: cleanList(raw.blind_spot_tags),
        feedback:
          typeof raw.feedback === "string" && raw.feedback.trim()
            ? raw.feedback.trim()
            : "Graded against FRV Stage 1 mark scheme.",
      });
    }
  }

  // Fallback for any item omitted by model output
  for (const item of items) {
    if (!resultMap.has(item.questionId)) {
      resultMap.set(item.questionId, {
        questionId: item.questionId,
        scoreAwarded: 0,
        pointsHit: [],
        pointsMissed: ["Manual review recommended — batch grader omitted item."],
        blindSpotTags: [],
        feedback: "Review against the official model answer.",
      });
    }
  }

  return resultMap;
}
