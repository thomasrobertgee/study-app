import { Type, type Schema } from "@google/genai";
import { getGenerationModel, getGeminiClient } from "@/lib/ai/gemini";
import { splitTextForExtraction } from "@/lib/ingestion/chunker";
import type {
  DoctrineCategory,
  FactCheckCitation,
  MatchDoctrineChunkRow,
  QuestionType,
  SuggestedRewrite,
} from "@/types/database";

export type DocumentClassification = "official_doctrine" | "past_questions";

export interface ClassifiedStudyDocument {
  classification: DocumentClassification;
  category: DoctrineCategory;
  title: string;
  reason: string;
}

const VALID_DOCTRINE_CATEGORIES: DoctrineCategory[] = [
  "OMS",
  "SEMP",
  "HAZMAT",
  "Fact Sheet",
  "Field Emergency Response Guide",
  "SOP",
  "Other",
];

const CLASSIFY_DOCUMENT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    classification: {
      type: Type.STRING,
      enum: ["official_doctrine", "past_questions"],
      description:
        "official_doctrine for Fire Rescue Victoria manuals, OMS, SEMP, SOPs, HAZMAT/Field Emergency Response Guides, legislation, or reference fact sheets. past_questions for practice exams, past participant question banks, quizzes, flashcards, or Q&A revision notes.",
    },
    category: {
      type: Type.STRING,
      enum: [
        "OMS",
        "SEMP",
        "HAZMAT",
        "Fact Sheet",
        "Field Emergency Response Guide",
        "SOP",
        "Other",
      ],
      description:
        "Best matching FRV doctrine category when classification is official_doctrine; use 'Other' for past_questions.",
    },
    title: {
      type: Type.STRING,
      description: "Clean, human-readable document title.",
    },
    reason: {
      type: Type.STRING,
      description: "Concise 1-sentence reason for this classification.",
    },
  },
  required: ["classification", "category", "title", "reason"],
};

export async function classifyStudyDocument(
  filename: string,
  relativePath: string,
  sampleText: string,
  model?: string,
): Promise<ClassifiedStudyDocument> {
  const ai = getGeminiClient();
  const words = sampleText.trim().split(/\s+/).slice(0, 1000).join(" ");

  const response = await ai.models.generateContent({
    model: model?.trim() || getGenerationModel(),
    contents: [
      "Classify this Fire Rescue Victoria (FRV) Station Officer Stage 1 study file into either 'official_doctrine' or 'past_questions'.",
      "- 'official_doctrine': authoritative reference manuals, Operational Management System (OMS) documents, SEMP, SOPs, HAZMAT guides, Field Emergency Response Guides, Fact Sheets, or legislation.",
      "- 'past_questions': past participant exam papers, practice questions, Q&A banks, quizzes, flashcards, or study answer sheets.",
      "",
      `FILENAME: ${filename}`,
      `RELATIVE PATH: ${relativePath}`,
      "",
      "FIRST ~1,000 WORDS:",
      words,
    ].join("\n"),
    config: {
      responseMimeType: "application/json",
      responseSchema: CLASSIFY_DOCUMENT_SCHEMA,
      temperature: 0.1,
      maxOutputTokens: 256,
    },
  });

  const fallbackTitle = filename
    .replace(/\.(pdf|docx|txt|csv)$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const jsonText = response.text?.trim();
  if (!jsonText) {
    return {
      classification: "official_doctrine",
      category: "Other",
      title: fallbackTitle || filename,
      reason: "Defaulted to official_doctrine after empty classifier output.",
    };
  }

  const parsed = JSON.parse(jsonText) as Record<string, unknown>;
  const classification: DocumentClassification =
    parsed.classification === "past_questions"
      ? "past_questions"
      : "official_doctrine";
  const category = VALID_DOCTRINE_CATEGORIES.includes(
    parsed.category as DoctrineCategory,
  )
    ? (parsed.category as DoctrineCategory)
    : "Other";

  return {
    classification,
    category,
    title:
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim()
        : fallbackTitle || filename,
    reason:
      typeof parsed.reason === "string" && parsed.reason.trim()
        ? parsed.reason.trim()
        : "",
  };
}

export interface ExtractedQuestion {
  type: QuestionType;
  prompt: string;
  options: string[] | null;
  model_answer: string;
  max_marks: number;
  source_reference: string;
}

export interface FactCheckOutcome {
  status: "verified" | "outdated" | "unverified";
  fact_check_notes: string;
  suggested_rewrite: SuggestedRewrite | null;
  source_doc_id: string | null;
  source_reference: string;
  citations: FactCheckCitation[];
}

const QUESTION_EXTRACTION_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            enum: ["mcq", "fill_gap", "short_answer"],
            description:
              "mcq for multiple choice, fill_gap for fill-in-the-blank/cloze, short_answer for written/open-ended responses.",
          },
          prompt: {
            type: Type.STRING,
            description: "The complete, standalone question stem or prompt.",
          },
          options: {
            type: Type.ARRAY,
            nullable: true,
            items: { type: Type.STRING },
            description:
              "Array of answer choices for mcq questions; null for fill_gap and short_answer.",
          },
          model_answer: {
            type: Type.STRING,
            description:
              "The complete model answer or mark-scheme points. For mcq, match the exact option text.",
          },
          max_marks: {
            type: Type.INTEGER,
            description: "Total available marks (minimum 1; default 1 for MCQ).",
          },
          source_reference: {
            type: Type.STRING,
            description:
              "Any cited doctrine document, section, OMS/SEMP reference, or page note from the source text, or empty string if none.",
          },
        },
        required: [
          "type",
          "prompt",
          "options",
          "model_answer",
          "max_marks",
          "source_reference",
        ],
      },
    },
  },
  required: ["questions"],
};

const FACT_CHECK_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    status: {
      type: Type.STRING,
      enum: ["verified", "outdated", "unverified"],
      description:
        "verified if supported by the doctrine chunks; outdated if doctrine contradicts or supersedes the question/answer; unverified if the chunks do not cover the topic.",
    },
    fact_check_notes: {
      type: Type.STRING,
      description:
        "Concise explanation citing exact doctrine titles/pages, why it passes, what contradicts it, or what is missing.",
    },
    cited_chunk_indices: {
      type: Type.ARRAY,
      items: { type: Type.INTEGER },
      description:
        "1-based indices of the provided doctrine chunks directly relied upon.",
    },
    source_reference: {
      type: Type.STRING,
      description:
        "Clean doctrine citation (e.g. 'OMS 04.01, p. 12') derived strictly from the cited chunks.",
    },
    suggested_rewrite: {
      type: Type.OBJECT,
      nullable: true,
      description:
        "Required when status is 'outdated'; null when status is 'verified' or 'unverified'.",
      properties: {
        prompt: { type: Type.STRING },
        options: {
          type: Type.ARRAY,
          nullable: true,
          items: { type: Type.STRING },
        },
        model_answer: { type: Type.STRING },
        max_marks: { type: Type.INTEGER },
        source_reference: { type: Type.STRING },
      },
      required: [
        "prompt",
        "options",
        "model_answer",
        "max_marks",
        "source_reference",
      ],
    },
  },
  required: [
    "status",
    "fact_check_notes",
    "cited_chunk_indices",
    "source_reference",
    "suggested_rewrite",
  ],
};

function normalizeQuestionType(value: unknown): QuestionType {
  if (value === "mcq" || value === "fill_gap" || value === "short_answer") {
    return value;
  }
  return "short_answer";
}

function normalizeOptions(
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

function bisectSliceOnNewline(slice: string): [string, string] | null {
  const mid = Math.floor(slice.length / 2);
  let splitIdx = slice.lastIndexOf("\n", mid);
  if (splitIdx < Math.floor(slice.length * 0.25)) {
    splitIdx = slice.indexOf("\n", mid);
  }
  if (splitIdx <= 0 || splitIdx >= slice.length - 1) {
    splitIdx = mid;
  }

  const left = slice.slice(0, splitIdx).trim();
  const right = slice.slice(splitIdx).trim();
  if (!left || !right) {
    return null;
  }
  return [left, right];
}

function normalizeExtractedItems(
  rawQuestions: Array<Record<string, unknown>>,
): ExtractedQuestion[] {
  const items: ExtractedQuestion[] = [];
  for (const rawItem of rawQuestions) {
    const type = normalizeQuestionType(rawItem.type);
    const prompt =
      typeof rawItem.prompt === "string" ? rawItem.prompt.trim() : "";
    const modelAnswer =
      typeof rawItem.model_answer === "string"
        ? rawItem.model_answer.trim()
        : "";

    if (!prompt || !modelAnswer) {
      continue;
    }

    const options = normalizeOptions(type, rawItem.options);
    const effectiveType: QuestionType =
      type === "mcq" && (!options || options.length < 2)
        ? "short_answer"
        : type;

    const rawMarks =
      typeof rawItem.max_marks === "number" &&
      Number.isFinite(rawItem.max_marks)
        ? Math.round(rawItem.max_marks)
        : 1;

    items.push({
      type: effectiveType,
      prompt,
      options: effectiveType === "mcq" ? options : null,
      model_answer: modelAnswer,
      max_marks: Math.max(1, rawMarks),
      source_reference:
        typeof rawItem.source_reference === "string"
          ? rawItem.source_reference.trim()
          : "",
    });
  }
  return items;
}

export async function extractStructuredQuestions(
  rawText: string,
  filename: string,
  model?: string,
): Promise<ExtractedQuestion[]> {
  const ai = getGeminiClient();
  const targetModel = model?.trim() || getGenerationModel();
  const slices = splitTextForExtraction(rawText, 3500);
  const allQuestions: ExtractedQuestion[] = [];

  async function extractSlice(
    slice: string,
    segmentLabel: string,
  ): Promise<ExtractedQuestion[]> {
    const response = await ai.models.generateContent({
      model: targetModel,
      contents: [
        `You are extracting Fire Rescue Victoria (FRV) Station Officer Stage 1 Written Exam study questions from an uploaded past-participant file ("${filename}", segment ${segmentLabel}).`,
        "Parse every genuine exam question into the requested JSON schema.",
        "Rules:",
        "- Use type 'mcq' when multiple-choice options are present; 'fill_gap' for blanks/cloze prompts (use ___ for blanks if needed); 'short_answer' for open written questions.",
        "- Preserve technical FRV terminology, mark allocations, and any cited source_reference.",
        "- If a question has no explicit model answer in the file, infer the concise factual answer ONLY if unambiguous; otherwise note '[Needs model answer verification]'.",
        "- Ignore decorative headers, page footers, and cover text.",
        "",
        "RAW CONTENT:",
        slice,
      ].join("\n"),
      config: {
        responseMimeType: "application/json",
        responseSchema: QUESTION_EXTRACTION_SCHEMA,
        temperature: 0.1,
        maxOutputTokens: 8192,
      },
    });

    const jsonText = response.text?.trim();
    if (!jsonText) {
      return [];
    }

    try {
      const parsed = JSON.parse(jsonText) as {
        questions?: Array<Record<string, unknown>>;
      };
      return normalizeExtractedItems(parsed.questions ?? []);
    } catch (parseErr) {
      if (slice.length > 800) {
        const pair = bisectSliceOnNewline(slice);
        if (pair) {
          const leftItems = await extractSlice(pair[0], `${segmentLabel}a`);
          const rightItems = await extractSlice(pair[1], `${segmentLabel}b`);
          return [...leftItems, ...rightItems];
        }
      }
      throw parseErr;
    }
  }

  for (let idx = 0; idx < slices.length; idx += 1) {
    const extracted = await extractSlice(
      slices[idx],
      `${idx + 1} of ${slices.length}`,
    );
    allQuestions.push(...extracted);
  }

  return allQuestions;
}

export async function factCheckQuestionAgainstDoctrine(
  question: ExtractedQuestion,
  chunks: MatchDoctrineChunkRow[],
  model?: string,
): Promise<FactCheckOutcome> {
  if (chunks.length === 0) {
    return {
      status: "unverified",
      fact_check_notes:
        "No matching official doctrine chunks were found in the indexed library.",
      suggested_rewrite: null,
      source_doc_id: null,
      source_reference: question.source_reference,
      citations: [],
    };
  }

  const ai = getGeminiClient();
  const formattedChunks = chunks
    .slice(0, 5)
    .map(
      (chunk, idx) =>
        `[CHUNK ${idx + 1}] Title: ${chunk.doc_title} | Category: ${chunk.doc_category} | Page: ${chunk.page_number} | Similarity: ${(chunk.similarity * 100).toFixed(1)}%\n${chunk.content.slice(0, 1800)}`,
    )
    .join("\n\n---\n\n");

  const questionSummary = [
    `Type: ${question.type}`,
    `Max Marks: ${question.max_marks}`,
    `Prompt: ${question.prompt}`,
    question.options ? `Options: ${JSON.stringify(question.options)}` : null,
    `Model Answer: ${question.model_answer}`,
    question.source_reference
      ? `Existing Source Reference: ${question.source_reference}`
      : null,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  const response = await ai.models.generateContent({
    model: model?.trim() || getGenerationModel(),
    contents: [
      "You are fact-checking an FRV Station Officer Stage 1 exam question strictly against the retrieved Official Doctrine excerpts below.",
      "Do NOT rely on outside memory if it is not supported by the excerpts.",
      "Classification rules:",
      "1. 'verified': The provided doctrine excerpts clearly support both the question premise and the model answer.",
      "2. 'outdated': The provided doctrine excerpts contradict, supersede, or show factual errors in the prompt, options, or model answer. You MUST populate 'suggested_rewrite' aligned strictly with the doctrine excerpts.",
      "3. 'unverified': None of the provided excerpts contain enough information to confirm or refute the question.",
      "",
      "QUESTION TO VERIFY:",
      questionSummary,
      "",
      "RETRIEVED OFFICIAL DOCTRINE CHUNKS:",
      formattedChunks,
    ].join("\n"),
    config: {
      responseMimeType: "application/json",
      responseSchema: FACT_CHECK_SCHEMA,
      temperature: 0.1,
      maxOutputTokens: 1024,
    },
  });

  const jsonText = response.text?.trim();
  if (!jsonText) {
    return {
      status: "unverified",
      fact_check_notes:
        "Fact-check model returned an empty response; marked unverified for manual review.",
      suggested_rewrite: null,
      source_doc_id: null,
      source_reference: question.source_reference,
      citations: [],
    };
  }

  const parsed = JSON.parse(jsonText) as {
    status?: unknown;
    fact_check_notes?: unknown;
    cited_chunk_indices?: unknown;
    source_reference?: unknown;
    suggested_rewrite?: Record<string, unknown> | null;
  };

  const status: FactCheckOutcome["status"] =
    parsed.status === "verified" ||
    parsed.status === "outdated" ||
    parsed.status === "unverified"
      ? parsed.status
      : "unverified";

  const citedIndices = Array.isArray(parsed.cited_chunk_indices)
    ? parsed.cited_chunk_indices
        .filter((i): i is number => typeof i === "number" && Number.isInteger(i))
        .map((i) => i - 1)
        .filter((idx) => idx >= 0 && idx < chunks.length)
    : [];

  const uniqueChunks = Array.from(new Set(citedIndices)).map((i) => chunks[i]);
  const effectiveChunks =
    uniqueChunks.length > 0
      ? uniqueChunks
      : status === "unverified"
        ? []
        : [chunks[0]];

  const citations: FactCheckCitation[] = effectiveChunks.map((chunk) => ({
    chunk_id: chunk.id,
    doc_id: chunk.doc_id,
    doc_title: chunk.doc_title,
    doc_category: chunk.doc_category,
    page_number: chunk.page_number,
    excerpt:
      chunk.content.length > 600
        ? `${chunk.content.slice(0, 600)}…`
        : chunk.content,
    similarity: chunk.similarity,
  }));

  let suggestedRewrite: SuggestedRewrite | null = null;
  if (status === "outdated" && parsed.suggested_rewrite) {
    const rw = parsed.suggested_rewrite;
    const rwPrompt =
      typeof rw.prompt === "string" && rw.prompt.trim()
        ? rw.prompt.trim()
        : question.prompt;
    const rwAnswer =
      typeof rw.model_answer === "string" && rw.model_answer.trim()
        ? rw.model_answer.trim()
        : question.model_answer;
    const rwOptions = normalizeOptions(question.type, rw.options);
    const rwMarks =
      typeof rw.max_marks === "number" && Number.isFinite(rw.max_marks)
        ? Math.max(1, Math.round(rw.max_marks))
        : question.max_marks;
    const rwRef =
      typeof rw.source_reference === "string" && rw.source_reference.trim()
        ? rw.source_reference.trim()
        : typeof parsed.source_reference === "string"
          ? parsed.source_reference.trim()
          : question.source_reference;

    suggestedRewrite = {
      prompt: rwPrompt,
      options: question.type === "mcq" ? (rwOptions ?? question.options) : null,
      model_answer: rwAnswer,
      max_marks: rwMarks,
      source_reference: rwRef,
    };
  }

  const primaryChunk = effectiveChunks[0] ?? null;
  const sourceReference =
    typeof parsed.source_reference === "string" && parsed.source_reference.trim()
      ? parsed.source_reference.trim()
      : primaryChunk
        ? `${primaryChunk.doc_title}, p. ${primaryChunk.page_number}`
        : question.source_reference;

  return {
    status,
    fact_check_notes:
      typeof parsed.fact_check_notes === "string"
        ? parsed.fact_check_notes.trim()
        : "",
    suggested_rewrite: suggestedRewrite,
    source_doc_id: primaryChunk ? primaryChunk.doc_id : null,
    source_reference: sourceReference,
    citations,
  };
}

export interface GeneratedGapQuestion extends ExtractedQuestion {
  source_chunk_index: number;
}

const GAP_FILLER_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            enum: ["mcq", "fill_gap", "short_answer"],
          },
          prompt: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            nullable: true,
            items: { type: Type.STRING },
          },
          model_answer: { type: Type.STRING },
          max_marks: { type: Type.INTEGER },
          source_reference: { type: Type.STRING },
          source_chunk_index: {
            type: Type.INTEGER,
            description:
              "1-based index of the provided doctrine chunk this question tests.",
          },
        },
        required: [
          "type",
          "prompt",
          "options",
          "model_answer",
          "max_marks",
          "source_reference",
          "source_chunk_index",
        ],
      },
    },
  },
  required: ["questions"],
};

export async function generateGapFillerQuestionsFromChunks(params: {
  docTitle: string;
  docCategory: string;
  chunks: Array<{ id: string; page_number: number; content: string }>;
  count: number;
}): Promise<GeneratedGapQuestion[]> {
  const { docTitle, docCategory, chunks } = params;
  const count = Math.min(10, Math.max(5, Math.round(params.count)));

  if (chunks.length === 0) {
    return [];
  }

  const ai = getGeminiClient();
  const cappedChunks = chunks.slice(0, 6);
  const formattedChunks = cappedChunks
    .map(
      (chunk, idx) =>
        `[CHUNK ${idx + 1}] Document: ${docTitle} (${docCategory}) | Page: ${chunk.page_number}\n${chunk.content.slice(0, 1800)}`,
    )
    .join("\n\n---\n\n");

  const response = await ai.models.generateContent({
    model: getGenerationModel(),
    contents: [
      `You are authoring ${count} high-yield Fire Rescue Victoria (FRV) Station Officer Stage 1 Written Exam questions directly from under-tested excerpts of "${docTitle}" (${docCategory}).`,
      "Requirements:",
      `- Generate exactly ${count} exam-style questions distributed across mcq, fill_gap, and short_answer.`,
      "- For mcq: include 4 realistic options in 'options' and set 'model_answer' to the exact winning option text; max_marks = 1.",
      "- For fill_gap: include a clear '___' blank in 'prompt', set 'options' to null, max_marks = 1.",
      "- For short_answer: write realistic Station Officer operational/command scenario or procedural questions worth 2 to 5 marks with concise bullet-point mark scheme in 'model_answer'; set 'options' to null.",
      "- Every question MUST be 100% grounded in the provided chunks and cite the exact document title + page number in 'source_reference' plus the 1-based 'source_chunk_index'.",
      "",
      "UNDER-TESTED DOCTRINE CHUNKS:",
      formattedChunks,
    ].join("\n"),
    config: {
      responseMimeType: "application/json",
      responseSchema: GAP_FILLER_SCHEMA,
      temperature: 0.25,
      maxOutputTokens: 3072,
    },
  });

  const jsonText = response.text?.trim();
  if (!jsonText) {
    return [];
  }

  const parsed = JSON.parse(jsonText) as {
    questions?: Array<Record<string, unknown>>;
  };

  const results: GeneratedGapQuestion[] = [];
  for (const raw of parsed.questions ?? []) {
    const type = normalizeQuestionType(raw.type);
    const prompt = typeof raw.prompt === "string" ? raw.prompt.trim() : "";
    const modelAnswer =
      typeof raw.model_answer === "string" ? raw.model_answer.trim() : "";
    if (!prompt || !modelAnswer) {
      continue;
    }

    const options = normalizeOptions(type, raw.options);
    const effectiveType: QuestionType =
      type === "mcq" && (!options || options.length < 2)
        ? "short_answer"
        : type;

    const rawIdx =
      typeof raw.source_chunk_index === "number" &&
      Number.isInteger(raw.source_chunk_index)
        ? raw.source_chunk_index - 1
        : 0;
    const safeIdx = Math.min(chunks.length - 1, Math.max(0, rawIdx));
    const chunk = chunks[safeIdx];

    const rawMarks =
      typeof raw.max_marks === "number" && Number.isFinite(raw.max_marks)
        ? Math.round(raw.max_marks)
        : effectiveType === "short_answer"
          ? 3
          : 1;

    results.push({
      type: effectiveType,
      prompt,
      options: effectiveType === "mcq" ? options : null,
      model_answer: modelAnswer,
      max_marks: Math.max(1, rawMarks),
      source_reference:
        typeof raw.source_reference === "string" && raw.source_reference.trim()
          ? raw.source_reference.trim()
          : `${docTitle}, p. ${chunk.page_number}`,
      source_chunk_index: safeIdx,
    });
  }

  return results;
}
