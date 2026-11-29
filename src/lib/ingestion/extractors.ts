import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { extractScannedPdfPagesWithGemini } from "@/lib/ai/gemini";
import type { ExtractedPage } from "@/lib/ingestion/chunker";

export class UnsupportedFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedFileError";
  }
}

export interface ExtractedDocument {
  pages: ExtractedPage[];
  rawText: string;
}

function cleanPageText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\t\f\v]+/g, " ")
    .replace(/ +/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractPdfPages(
  buffer: Uint8Array,
): Promise<ExtractedPage[]> {
  // Always copy before passing to PDF.js / unpdf because PDF.js transfers and detaches the ArrayBuffer.
  const copy = new Uint8Array(buffer.byteLength);
  copy.set(buffer);
  const pdf = await getDocumentProxy(copy);
  const { text } = await extractText(pdf, { mergePages: false });

  const pages: ExtractedPage[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const cleaned = cleanPageText(text[i] ?? "");
    if (cleaned.length > 0) {
      pages.push({
        pageNumber: i + 1,
        text: cleaned,
      });
    }
  }

  return pages;
}

export async function extractDocxText(buffer: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer });
  return result.value.replace(/\r\n/g, "\n").trim();
}

/**
 * RFC 4180 CSV parser that handles quoted fields, escaped quotes (""),
 * and embedded newlines, formatting each row into labeled key-value text.
 */
export function parseCsvToReadableText(raw: string): string {
  const normalized = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return "";
  }

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i += 1) {
    const char = normalized[i];
    const nextChar = normalized[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (char === "\n") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += char;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  if (rows.length === 0) {
    return "";
  }

  const headers = rows[0].map((h, idx) => h || `Column_${idx + 1}`);
  const dataRows = rows.length > 1 ? rows.slice(1) : rows;

  return dataRows
    .map((cells, rowIdx) => {
      const pairs = cells
        .map((value, colIdx) => {
          if (!value) {
            return null;
          }
          const header = headers[colIdx] ?? `Column_${colIdx + 1}`;
          return `${header}: ${value}`;
        })
        .filter((line): line is string => line !== null);

      return pairs.length > 0 ? `Row ${rowIdx + 1}:\n${pairs.join("\n")}` : "";
    })
    .filter((block) => block.length > 0)
    .join("\n\n");
}

export async function extractDocumentFromBuffer(
  filename: string,
  buffer: Buffer,
  options?: { ocrModel?: string },
): Promise<ExtractedDocument> {
  const lower = filename.toLowerCase();

  if (buffer.byteLength === 0) {
    throw new UnsupportedFileError(`File "${filename}" is empty.`);
  }

  if (lower.endsWith(".pdf")) {
    let pages = await extractPdfPages(buffer);

    const nonWhitespaceChars = pages
      .map((p) => p.text.replace(/\s+/g, ""))
      .join("").length;

    if (pages.length === 0 || nonWhitespaceChars < 40) {
      console.log(
        `[OCR] "${filename}" has no selectable text — extracting via Gemini native PDF input...`,
      );
      const ocrPages = await extractScannedPdfPagesWithGemini(
        buffer,
        filename,
        options?.ocrModel,
      );
      pages = ocrPages
        .map((page) => ({
          pageNumber: page.pageNumber,
          text: cleanPageText(page.text),
        }))
        .filter((page) => page.text.length > 0);
    }

    const rawText = pages
      .map((page) => `[Page ${page.pageNumber}]\n${page.text}`)
      .join("\n\n");
    if (!rawText.trim()) {
      throw new UnsupportedFileError(
        `No extractable text found in PDF "${filename}" even after Gemini OCR.`,
      );
    }
    return { pages, rawText };
  }

  if (lower.endsWith(".docx")) {
    const rawText = await extractDocxText(buffer);
    if (!rawText) {
      throw new UnsupportedFileError(
        `No extractable text found in DOCX "${filename}".`,
      );
    }
    return {
      pages: [{ pageNumber: 1, text: rawText }],
      rawText,
    };
  }

  if (lower.endsWith(".csv")) {
    const raw = buffer.toString("utf-8");
    const rawText = parseCsvToReadableText(raw);
    if (!rawText) {
      throw new UnsupportedFileError(
        `No readable rows found in CSV "${filename}".`,
      );
    }
    return {
      pages: [{ pageNumber: 1, text: rawText }],
      rawText,
    };
  }

  if (lower.endsWith(".txt")) {
    const rawText = buffer.toString("utf-8").replace(/\r\n/g, "\n").trim();
    if (!rawText) {
      throw new UnsupportedFileError(`Text file "${filename}" is empty.`);
    }
    return {
      pages: [{ pageNumber: 1, text: rawText }],
      rawText,
    };
  }

  throw new UnsupportedFileError(
    `Unsupported file format for "${filename}". Accepted formats: PDF, DOCX, TXT, CSV.`,
  );
}

export async function extractQuestionsFileText(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const doc = await extractDocumentFromBuffer(
    file.name,
    Buffer.from(arrayBuffer),
  );
  return doc.rawText;
}
