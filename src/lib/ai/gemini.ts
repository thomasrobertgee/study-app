import {
  createPartFromUri,
  GoogleGenAI,
  Type,
  type Schema,
} from "@google/genai";

export const EMBEDDING_DIMENSIONS = 768;

export function getEmbeddingModel(): string {
  return process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-2";
}

export function getGenerationModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
}

export function getFastRagModel(): string {
  return process.env.GEMINI_FLASH_LITE_MODEL?.trim() || "gemini-3.5-flash-lite";
}

export const EMBEDDING_MODEL = getEmbeddingModel();
export const GENERATION_MODEL = getGenerationModel();
export const FAST_RAG_MODEL = getFastRagModel();

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured in environment variables.",
    );
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

export function formatVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  return (
    msg.includes("429") ||
    msg.includes("500") ||
    msg.includes("503") ||
    msg.includes("rate") ||
    msg.includes("resource_exhausted") ||
    msg.includes("unavailable") ||
    msg.includes("timeout")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function embedText(text: string): Promise<number[]> {
  const normalized = text.trim();
  if (!normalized) {
    throw new Error("Cannot generate an embedding for empty text.");
  }

  const ai = getGeminiClient();
  const model = getEmbeddingModel();
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await ai.models.embedContent({
        model,
        contents: normalized,
        config: {
          outputDimensionality: EMBEDDING_DIMENSIONS,
        },
      });

      const values = response.embeddings?.[0]?.values;
      if (!values || values.length !== EMBEDDING_DIMENSIONS) {
        throw new Error(
          `Expected ${EMBEDDING_DIMENSIONS}-dimensional embedding, received ${values?.length ?? 0}.`,
        );
      }

      return values;
    } catch (err) {
      if (attempt < maxAttempts && isRetryableError(err)) {
        await sleep(400 * 2 ** (attempt - 1));
        continue;
      }
      throw err;
    }
  }

  throw new Error("Embedding failed after maximum retries.");
}

/**
 * Embeds each chunk individually using a bounded concurrency pool so every
 * input string reliably receives its own 768-dimension vector in exact order.
 */
export async function embedTexts(
  texts: string[],
  concurrency: number = 5,
): Promise<number[][]> {
  if (texts.length === 0) {
    return [];
  }

  const results: number[][] = new Array(texts.length);
  const workerCount = Math.max(1, Math.min(concurrency, texts.length));
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const idx = nextIndex;
      nextIndex += 1;
      if (idx >= texts.length) {
        return;
      }
      results[idx] = await embedText(texts[idx]);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

const SCANNED_PDF_PAGES_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    pages: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          page_number: {
            type: Type.INTEGER,
            description: "1-based page number of the PDF.",
          },
          text: {
            type: Type.STRING,
            description:
              "Complete extracted text from that page, preserving headings, bullet points, tables, numbers, units, and Fire Rescue Victoria terminology.",
          },
        },
        required: ["page_number", "text"],
      },
    },
  },
  required: ["pages"],
};

const INLINE_PDF_MAX_BYTES = 14 * 1024 * 1024;

export async function extractScannedPdfPagesWithGemini(
  pdfData: Buffer | Uint8Array,
  filename: string,
  model?: string,
): Promise<Array<{ pageNumber: number; text: string }>> {
  const pdfBuffer = Buffer.from(pdfData);
  if (pdfBuffer.byteLength === 0) {
    throw new Error(
      `Cannot OCR "${filename}": PDF buffer is empty (0 bytes).`,
    );
  }

  const ai = getGeminiClient();
  const targetModel = model?.trim() || getGenerationModel();
  const promptText = [
    `Extract all readable text page-by-page from this scanned PDF ("${filename}").`,
    "Preserve exact numbers, isolation/evacuation distances, PPE/BA rules, headings, lists, and tables as plain text.",
    "Do not summarize or omit details. Return one entry per non-blank page with its 1-based page_number.",
  ].join(" ");

  let response;

  if (pdfBuffer.byteLength <= INLINE_PDF_MAX_BYTES) {
    const base64String = pdfBuffer.toString("base64");
    response = await ai.models.generateContent({
      model: targetModel,
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                data: base64String,
                mimeType: "application/pdf",
              },
            },
            { text: promptText },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: SCANNED_PDF_PAGES_SCHEMA,
        temperature: 0,
        maxOutputTokens: 8192,
      },
    });
  } else {
    const uploaded = await ai.files.upload({
      file: new Blob([new Uint8Array(pdfBuffer)], {
        type: "application/pdf",
      }),
      config: {
        mimeType: "application/pdf",
        displayName: filename,
      },
    });

    try {
      let fileState = uploaded;
      const deadline = Date.now() + 60_000;
      while (
        fileState.state === "PROCESSING" &&
        fileState.name &&
        Date.now() < deadline
      ) {
        await sleep(1500);
        fileState = await ai.files.get({ name: fileState.name });
      }

      if (!fileState.uri) {
        throw new Error(
          `Uploaded PDF "${filename}" did not return a file URI (state: ${fileState.state ?? "unknown"}).`,
        );
      }

      response = await ai.models.generateContent({
        model: targetModel,
        contents: [
          {
            role: "user",
            parts: [
              createPartFromUri(fileState.uri, "application/pdf"),
              { text: promptText },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: SCANNED_PDF_PAGES_SCHEMA,
          temperature: 0,
          maxOutputTokens: 8192,
        },
      });
    } finally {
      if (uploaded.name) {
        await ai.files.delete({ name: uploaded.name }).catch(() => {});
      }
    }
  }

  const jsonText = response.text?.trim();
  if (!jsonText) {
    return [];
  }

  const parsed = JSON.parse(jsonText) as {
    pages?: Array<{ page_number?: unknown; text?: unknown }>;
  };

  const pages: Array<{ pageNumber: number; text: string }> = [];
  for (const item of parsed.pages ?? []) {
    const pageNumber =
      typeof item.page_number === "number" &&
      Number.isInteger(item.page_number) &&
      item.page_number >= 1
        ? item.page_number
        : pages.length + 1;
    const text = typeof item.text === "string" ? item.text.trim() : "";
    if (text.length > 0) {
      pages.push({ pageNumber, text });
    }
  }

  return pages.sort((a, b) => a.pageNumber - b.pageNumber);
}
