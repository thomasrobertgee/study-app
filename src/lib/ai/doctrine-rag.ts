import { Type, type Schema } from "@google/genai";
import { getFastRagModel, getGeminiClient } from "@/lib/ai/gemini";
import type { MatchDoctrineChunkRow } from "@/types/database";

export interface DoctrineRagCitation {
  chunk_id: string;
  doc_title: string;
  doc_category: string;
  page_number: number;
}

export interface DoctrineRagSynthesis {
  covered: boolean;
  answer: string;
  citations: DoctrineRagCitation[];
}

const STRICT_DOCTRINE_RAG_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    covered: {
      type: Type.BOOLEAN,
      description:
        "True ONLY if the retrieved doctrine excerpts directly answer the user's query. False if the excerpts do not contain enough information.",
    },
    answer: {
      type: Type.STRING,
      description:
        "If covered is true: a concise, accurate operational answer citing the exact document title and page number inline (e.g. [OMS 04.01, p. 12]). If covered is false: explicitly state that this topic is not covered in the uploaded official doctrine.",
    },
    cited_chunk_indices: {
      type: Type.ARRAY,
      items: { type: Type.INTEGER },
      description:
        "1-based indices of the provided doctrine chunks actually used to form the answer.",
    },
  },
  required: ["covered", "answer", "cited_chunk_indices"],
};

const NOT_COVERED_DEFAULT =
  "This topic is not covered in your uploaded official doctrine PDFs.";

export async function synthesizeStrictDoctrineAnswer(
  query: string,
  chunks: MatchDoctrineChunkRow[],
): Promise<DoctrineRagSynthesis> {
  if (chunks.length === 0) {
    return {
      covered: false,
      answer: NOT_COVERED_DEFAULT,
      citations: [],
    };
  }

  const ai = getGeminiClient();
  const cappedChunks = chunks.slice(0, 5);
  const formattedChunks = cappedChunks
    .map(
      (chunk, idx) =>
        `[EXCERPT ${idx + 1}] Document: "${chunk.doc_title}" (${chunk.doc_category}) | Page: ${chunk.page_number}\n${chunk.content.slice(0, 1800)}`,
    )
    .join("\n\n---\n\n");

  const response = await ai.models.generateContent({
    model: getFastRagModel(),
    contents: [
      "You are a strict Fire Rescue Victoria (FRV) Official Doctrine retrieval assistant.",
      "Answer the query using ONLY the retrieved doctrine excerpts provided below.",
      "STRICT GROUNDING RULES:",
      "1. Never use outside memory or assumptions. Only state facts explicitly present in the excerpts.",
      "2. Always cite exact document title and page number in your answer (e.g., (OMS 04.01, p. 12)).",
      "3. If the excerpts do not contain the answer to the query, set covered = false and explicitly state: 'This is not covered in the uploaded official doctrine.'",
      "",
      `QUERY: ${query}`,
      "",
      "RETRIEVED OFFICIAL DOCTRINE CHUNKS:",
      formattedChunks,
    ].join("\n"),
    config: {
      responseMimeType: "application/json",
      responseSchema: STRICT_DOCTRINE_RAG_SCHEMA,
      temperature: 0.1,
      maxOutputTokens: 768,
    },
  });

  const jsonText = response.text?.trim();
  if (!jsonText) {
    return {
      covered: false,
      answer: NOT_COVERED_DEFAULT,
      citations: [],
    };
  }

  const parsed = JSON.parse(jsonText) as {
    covered?: unknown;
    answer?: unknown;
    cited_chunk_indices?: unknown;
  };

  const covered = parsed.covered === true;
  const answer =
    typeof parsed.answer === "string" && parsed.answer.trim()
      ? parsed.answer.trim()
      : NOT_COVERED_DEFAULT;

  if (!covered) {
    return {
      covered: false,
      answer,
      citations: [],
    };
  }

  const indices = Array.isArray(parsed.cited_chunk_indices)
    ? parsed.cited_chunk_indices
        .filter((i): i is number => typeof i === "number" && Number.isInteger(i))
        .map((i) => i - 1)
        .filter((idx) => idx >= 0 && idx < chunks.length)
    : [];

  const uniqueChunks = Array.from(new Set(indices)).map((i) => chunks[i]);
  const effectiveChunks = uniqueChunks.length > 0 ? uniqueChunks : [chunks[0]];

  return {
    covered: true,
    answer,
    citations: effectiveChunks.map((chunk) => ({
      chunk_id: chunk.id,
      doc_title: chunk.doc_title,
      doc_category: chunk.doc_category,
      page_number: chunk.page_number,
    })),
  };
}
