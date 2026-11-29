import { Type, type Schema } from "@google/genai";
import { getFastRagModel, getGeminiClient } from "@/lib/ai/gemini";

export interface ShortAnswerAssessment {
  score_awarded: number;
  points_hit: string[];
  points_missed: string[];
  blind_spot_tags: string[];
  feedback: string;
  memory_hook: string | null;
}

const SHORT_ANSWER_ASSESSMENT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    score_awarded: {
      type: Type.NUMBER,
      description:
        "Marks awarded from 0 up to max_marks (allow 0.5 increments where partially demonstrated).",
    },
    points_hit: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Key operational actions, safety considerations, or doctrine requirements correctly addressed by the candidate.",
    },
    points_missed: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Important marking points from the model answer or official doctrine omitted or stated inaccurately.",
    },
    blind_spot_tags: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Concise operational blind-spot tags for missed/weak areas (e.g., 'PPE/BA', 'OIC Notifications', 'Evacuation Distances', 'Legislation', 'Incident Command', 'HAZMAT', 'Fireground Safety'). Empty array if full marks.",
    },
    feedback: {
      type: Type.STRING,
      description:
        "Concise, constructive FRV assessor feedback explaining why marks were awarded or deducted.",
    },
    memory_hook: {
      type: Type.STRING,
      nullable: true,
      description:
        "Plain-English fireground memory hook or mnemonic when requested for a leech question; null otherwise.",
    },
  },
  required: [
    "score_awarded",
    "points_hit",
    "points_missed",
    "blind_spot_tags",
    "feedback",
    "memory_hook",
  ],
};

const FILL_GAP_EQUIVALENCE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    is_correct: {
      type: Type.BOOLEAN,
      description:
        "True if the candidate's answer conveys the exact same operational value, unit, acronym, or concept as the model answer.",
    },
    feedback: {
      type: Type.STRING,
      description: "Brief 1-sentence explanation.",
    },
  },
  required: ["is_correct", "feedback"],
};

const MEMORY_HOOK_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    memory_hook: {
      type: Type.STRING,
      description:
        "A short, practical, plain-English operational memory hook or mental anchor so an FRV firefighter never forgets this rule under exam pressure.",
    },
  },
  required: ["memory_hook"],
};

function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

function cleanStringList(input: unknown): string[] {
  if (!Array.isArray(input)) {
    return [];
  }
  return input
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0);
}

export async function gradeShortAnswerWithFRVAssessor(params: {
  prompt: string;
  modelAnswer: string;
  maxMarks: number;
  userAnswer: string;
  doctrineContext: string;
  includeMemoryHook: boolean;
}): Promise<ShortAnswerAssessment> {
  const {
    prompt,
    modelAnswer,
    maxMarks,
    userAnswer,
    doctrineContext,
    includeMemoryHook,
  } = params;

  const trimmedContext = doctrineContext.trim().slice(0, 3500);
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: getFastRagModel(),
    contents: [
      "You are an experienced Fire Rescue Victoria (FRV) Station Officer Stage 1 Written Exam Assessor.",
      "Grade the candidate's response the way real FRV assessors grade: award credit for sound operational intent, firefighter/public safety priorities, and competent practical understanding of actions and considerations — NOT word-perfect verbatim matching.",
      "Be fair but rigorous on safety-critical omissions (e.g., BA/PPE controls, OIC/Comms notifications, isolation/evacuation distances, legislative obligations, command handover).",
      "",
      `MAX MARKS: ${maxMarks}`,
      `QUESTION PROMPT:\n${prompt}`,
      "",
      `OFFICIAL MODEL ANSWER / MARK SCHEME:\n${modelAnswer}`,
      "",
      trimmedContext
        ? `CITED OFFICIAL DOCTRINE CONTEXT:\n${trimmedContext}`
        : "CITED OFFICIAL DOCTRINE CONTEXT: (None linked)",
      "",
      `CANDIDATE RESPONSE:\n${userAnswer}`,
      "",
      includeMemoryHook
        ? "LEECH DRILL REQUIREMENT: Because the candidate has lapsed on this question multiple times, also populate 'memory_hook' with a crisp, plain-English fireground memory hook."
        : "Set 'memory_hook' to null.",
    ].join("\n"),
    config: {
      responseMimeType: "application/json",
      responseSchema: SHORT_ANSWER_ASSESSMENT_SCHEMA,
      temperature: 0.15,
      maxOutputTokens: 768,
    },
  });

  const jsonText = response.text?.trim();
  if (!jsonText) {
    return {
      score_awarded: 0,
      points_hit: [],
      points_missed: ["Unable to obtain AI assessor response."],
      blind_spot_tags: [],
      feedback: "Assessment returned an empty response. Review the model answer.",
      memory_hook: null,
    };
  }

  const parsed = JSON.parse(jsonText) as Record<string, unknown>;
  const rawScore =
    typeof parsed.score_awarded === "number" &&
    Number.isFinite(parsed.score_awarded)
      ? parsed.score_awarded
      : 0;
  const clampedScore = Math.min(
    maxMarks,
    Math.max(0, roundToHalf(rawScore)),
  );

  return {
    score_awarded: clampedScore,
    points_hit: cleanStringList(parsed.points_hit),
    points_missed: cleanStringList(parsed.points_missed),
    blind_spot_tags: cleanStringList(parsed.blind_spot_tags),
    feedback:
      typeof parsed.feedback === "string" && parsed.feedback.trim()
        ? parsed.feedback.trim()
        : "Assessed against FRV mark scheme.",
    memory_hook:
      includeMemoryHook &&
      typeof parsed.memory_hook === "string" &&
      parsed.memory_hook.trim()
        ? parsed.memory_hook.trim()
        : null,
  };
}

export async function checkFillGapEquivalence(
  prompt: string,
  modelAnswer: string,
  userAnswer: string,
): Promise<{ isCorrect: boolean; feedback: string }> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: getFastRagModel(),
    contents: [
      "You are checking a Fire Rescue Victoria (FRV) fill-in-the-gap answer.",
      "Determine whether the candidate's answer is operationally equivalent to the model answer (accepting standard FRV abbreviations, minor spelling variants, or equivalent phrasing, while rejecting wrong numbers/units/concepts).",
      `Prompt: ${prompt}`,
      `Model Answer: ${modelAnswer}`,
      `Candidate Answer: ${userAnswer}`,
    ].join("\n"),
    config: {
      responseMimeType: "application/json",
      responseSchema: FILL_GAP_EQUIVALENCE_SCHEMA,
      temperature: 0,
      maxOutputTokens: 192,
    },
  });

  const jsonText = response.text?.trim();
  if (!jsonText) {
    return {
      isCorrect: false,
      feedback: "Compare your answer against the exact model wording.",
    };
  }

  const parsed = JSON.parse(jsonText) as {
    is_correct?: unknown;
    feedback?: unknown;
  };
  return {
    isCorrect: parsed.is_correct === true,
    feedback:
      typeof parsed.feedback === "string" && parsed.feedback.trim()
        ? parsed.feedback.trim()
        : "",
  };
}

export async function generateLeechMemoryHook(
  prompt: string,
  modelAnswer: string,
  doctrineContext: string,
): Promise<string> {
  const trimmedContext = doctrineContext.trim().slice(0, 1500);
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: getFastRagModel(),
    contents: [
      "An FRV Station Officer candidate keeps missing this exam question (lapse count >= 3).",
      "Write a concise, plain-English fireground memory hook (2-3 sentences max) that connects the rule to real operational reasoning so it sticks immediately.",
      `Question: ${prompt}`,
      `Model Answer: ${modelAnswer}`,
      trimmedContext ? `Doctrine Context:\n${trimmedContext}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
    config: {
      responseMimeType: "application/json",
      responseSchema: MEMORY_HOOK_SCHEMA,
      temperature: 0.3,
      maxOutputTokens: 256,
    },
  });

  const jsonText = response.text?.trim();
  if (!jsonText) {
    return "Anchor this rule to the primary life-safety or incident-command consequence on the fireground.";
  }

  const parsed = JSON.parse(jsonText) as { memory_hook?: unknown };
  return typeof parsed.memory_hook === "string" && parsed.memory_hook.trim()
    ? parsed.memory_hook.trim()
    : "Anchor this rule to the primary life-safety or incident-command consequence on the fireground.";
}
