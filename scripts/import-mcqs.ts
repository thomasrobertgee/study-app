import "./load-env";

import fs from "fs/promises";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  embedText,
  formatVectorLiteral,
  getEmbeddingModel,
} from "@/lib/ai/gemini";
import { createInitialFsrsState } from "@/lib/fsrs/scheduler";
import type { Database, Json, MatchQuestionRow } from "@/types/database";

const DEFAULT_INPUT_PATH = path.resolve(
  process.cwd(),
  "study-material",
  "generated-mcqs.json",
);
const DUPLICATE_SIMILARITY_THRESHOLD = 0.88;
const DOC_FUZZY_MATCH_THRESHOLD = 0.45;

interface RawMcqInput {
  prompt?: unknown;
  options?: unknown;
  model_answer?: unknown;
  max_marks?: unknown;
  source_reference?: unknown;
}

interface ValidatedMcq {
  prompt: string;
  options: string[];
  model_answer: string;
  max_marks: number;
  source_reference: string;
}

interface DoctrineDocRecord {
  id: string;
  title: string;
  category: string;
}

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "into",
  "frv",
  "page",
  "section",
  "sec",
  "part",
  "chapter",
  "chap",
  "para",
  "clause",
  "version",
  "doc",
  "document",
  "pdf",
]);

function printUsage() {
  console.log(
    [
      "Usage: npm run import-mcqs [-- <path-to-json>] [--dry-run]",
      "",
      "Options:",
      "  <path-to-json>  Optional path to MCQ JSON file (default: study-material/generated-mcqs.json)",
      "  --dry-run       Embed and check duplicates/doctrine matching without inserting into Supabase",
      "  --help, -h      Show this help message",
    ].join("\n"),
  );
}

function normalizeDocText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\.(pdf|docx|txt|csv)\b/g, " ")
    .replace(/\b(p|pp|pg|page|pages|sec|section|s)\.?\s*\d+[\w.-]*/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function extractDocTokens(normalized: string): string[] {
  return normalized
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

interface DocCode {
  prefix: string;
  number: string;
}

function extractDocCodes(raw: string): DocCode[] {
  const matches: DocCode[] = [];
  const regex = /\b(oms|sop|sopv|semp|ferg|fs|jsop)\s*[-_#:/ ]*\s*0*(\d+)\b/gi;
  let match: RegExpExecArray | null = regex.exec(raw);
  while (match) {
    matches.push({
      prefix: match[1].toLowerCase(),
      number: match[2],
    });
    match = regex.exec(raw);
  }
  return matches;
}

function characterBigramDice(a: string, b: string): number {
  const cleanA = a.replace(/\s+/g, "");
  const cleanB = b.replace(/\s+/g, "");
  if (cleanA.length < 2 || cleanB.length < 2) {
    return cleanA === cleanB && cleanA.length > 0 ? 1 : 0;
  }

  const bigramsA = new Map<string, number>();
  for (let i = 0; i < cleanA.length - 1; i += 1) {
    const bg = cleanA.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1);
  }

  let overlap = 0;
  for (let i = 0; i < cleanB.length - 1; i += 1) {
    const bg = cleanB.slice(i, i + 2);
    const count = bigramsA.get(bg) ?? 0;
    if (count > 0) {
      overlap += 1;
      bigramsA.set(bg, count - 1);
    }
  }

  return (2 * overlap) / (cleanA.length - 1 + (cleanB.length - 1));
}

function scoreDoctrineTitleMatch(
  sourceReference: string,
  doc: DoctrineDocRecord,
): number {
  const normRef = normalizeDocText(sourceReference);
  const normTitle = normalizeDocText(doc.title);

  if (!normRef || !normTitle) {
    return 0;
  }

  if (normRef === normTitle) {
    return 1;
  }

  // Structured FRV document codes (e.g. OMS 023, SOP 14, FERG 2)
  const refCodes = extractDocCodes(sourceReference);
  const docCodes = extractDocCodes(`${doc.category} ${doc.title}`);
  if (refCodes.length > 0 && docCodes.length > 0) {
    const hasExactCodeMatch = refCodes.some((rc) =>
      docCodes.some(
        (dc) => dc.prefix === rc.prefix && dc.number === rc.number,
      ),
    );
    if (hasExactCodeMatch) {
      return 0.95;
    }

    const samePrefixConflict = refCodes.some((rc) =>
      docCodes.some(
        (dc) => dc.prefix === rc.prefix && dc.number !== rc.number,
      ),
    );
    if (samePrefixConflict) {
      return 0.05;
    }
  }

  // Substring containment (common when source_reference includes page/section info)
  if (normRef.includes(normTitle) || normTitle.includes(normRef)) {
    const minLen = Math.min(normRef.length, normTitle.length);
    const maxLen = Math.max(normRef.length, normTitle.length);
    return 0.8 + 0.15 * (minLen / maxLen);
  }

  const refTokens = new Set(extractDocTokens(normRef));
  const titleTokens = new Set(extractDocTokens(normTitle));

  let tokenScore = 0;
  if (refTokens.size > 0 && titleTokens.size > 0) {
    let intersection = 0;
    for (const token of refTokens) {
      if (titleTokens.has(token)) {
        intersection += 1;
      }
    }
    const diceTokens = (2 * intersection) / (refTokens.size + titleTokens.size);
    const containment =
      intersection / Math.min(refTokens.size, titleTokens.size);
    tokenScore = 0.6 * diceTokens + 0.4 * containment;
  }

  const bigramScore = characterBigramDice(normRef, normTitle);
  return Math.max(tokenScore, bigramScore * 0.85);
}

function fuzzyMatchDoctrineDoc(
  sourceReference: string,
  docs: DoctrineDocRecord[],
): DoctrineDocRecord | null {
  if (!sourceReference.trim() || docs.length === 0) {
    return null;
  }

  let bestDoc: DoctrineDocRecord | null = null;
  let bestScore = 0;

  for (const doc of docs) {
    const score = scoreDoctrineTitleMatch(sourceReference, doc);
    if (score > bestScore) {
      bestScore = score;
      bestDoc = doc;
    }
  }

  return bestScore >= DOC_FUZZY_MATCH_THRESHOLD ? bestDoc : null;
}

function validateMcqItem(raw: RawMcqInput): ValidatedMcq | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const prompt = typeof raw.prompt === "string" ? raw.prompt.trim() : "";
  const modelAnswer =
    typeof raw.model_answer === "string" ? raw.model_answer.trim() : "";
  const sourceReference =
    typeof raw.source_reference === "string" ? raw.source_reference.trim() : "";

  const options = Array.isArray(raw.options)
    ? raw.options
        .filter((opt): opt is string => typeof opt === "string")
        .map((opt) => opt.trim())
        .filter(Boolean)
    : [];

  if (!prompt || !modelAnswer || options.length < 2) {
    return null;
  }

  const parsedMarks =
    typeof raw.max_marks === "number" && Number.isFinite(raw.max_marks)
      ? Math.max(1, Math.round(raw.max_marks))
      : 1;

  return {
    prompt,
    options,
    model_answer: modelAnswer,
    max_marks: parsedMarks,
    source_reference: sourceReference,
  };
}

function parseVectorString(raw: string | null): number[] | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) {
    return null;
  }
  const nums = trimmed
    .slice(1, -1)
    .split(",")
    .map((n) => Number(n));
  return nums.length > 0 && nums.every((n) => Number.isFinite(n)) ? nums : null;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

async function findDuplicateQuestion(
  supabase: SupabaseClient<Database>,
  embedding: number[],
  vectorLiteral: string,
): Promise<MatchQuestionRow | null> {
  const { data, error } = await supabase.rpc("match_questions", {
    query_embedding: vectorLiteral,
    match_threshold: DUPLICATE_SIMILARITY_THRESHOLD,
    match_count: 1,
    exclude_statuses: ["archived"],
  });

  if (!error) {
    return data?.[0] ?? null;
  }

  // Fallback if service_role RPC grant migration hasn't been applied yet
  const { data: rows, error: fallbackError } = await supabase
    .from("questions")
    .select(
      "id, type, prompt, options, model_answer, max_marks, source_reference, status, embedding",
    )
    .neq("status", "archived")
    .not("embedding", "is", null);

  if (fallbackError) {
    throw new Error(`Duplicate check failed: ${fallbackError.message}`);
  }

  let best: MatchQuestionRow | null = null;
  for (const row of rows ?? []) {
    const vec = parseVectorString(row.embedding);
    if (!vec) continue;
    const sim = cosineSimilarity(embedding, vec);
    if (
      sim > DUPLICATE_SIMILARITY_THRESHOLD &&
      (!best || sim > best.similarity)
    ) {
      best = {
        id: row.id,
        type: row.type,
        prompt: row.prompt,
        options: row.options,
        model_answer: row.model_answer,
        max_marks: row.max_marks,
        source_reference: row.source_reference,
        status: row.status,
        similarity: sim,
      };
    }
  }

  return best;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printUsage();
    return;
  }

  const dryRun = args.includes("--dry-run");
  const customPathArg = args.find((arg) => !arg.startsWith("-"));
  const inputPath = customPathArg
    ? path.resolve(process.cwd(), customPathArg)
    : DEFAULT_INPUT_PATH;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey || !geminiKey) {
    console.error(
      "Missing required environment variables in .env.local:\n" +
        (!supabaseUrl ? "  - NEXT_PUBLIC_SUPABASE_URL\n" : "") +
        (!serviceRoleKey ? "  - SUPABASE_SERVICE_ROLE_KEY\n" : "") +
        (!geminiKey ? "  - GEMINI_API_KEY\n" : ""),
    );
    process.exit(1);
  }

  let rawContent: string;
  try {
    rawContent = await fs.readFile(inputPath, "utf-8");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Failed to read MCQ JSON file at "${inputPath}": ${msg}`);
    process.exit(1);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawContent);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Invalid JSON in "${inputPath}": ${msg}`);
    process.exit(1);
  }

  const rawItems: RawMcqInput[] = Array.isArray(parsedJson)
    ? parsedJson
    : parsedJson &&
        typeof parsedJson === "object" &&
        Array.isArray((parsedJson as { questions?: unknown }).questions)
      ? ((parsedJson as { questions: RawMcqInput[] }).questions ?? [])
      : [];

  if (rawItems.length === 0) {
    console.log(`No MCQ items found in "${inputPath}".`);
    return;
  }

  const supabase = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: docsData, error: docsError } = await supabase
    .from("doctrine_docs")
    .select("id, title, category");

  if (docsError) {
    throw new Error(`Failed to fetch doctrine_docs: ${docsError.message}`);
  }

  const doctrineDocs: DoctrineDocRecord[] = docsData ?? [];

  console.log(
    `Importing ${rawItems.length} MCQ item(s) from ${path.relative(process.cwd(), inputPath)} using ${getEmbeddingModel()}${dryRun ? " [DRY RUN]" : ""}...`,
  );

  let insertedCount = 0;
  let linkedDocCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;

  for (let i = 0; i < rawItems.length; i += 1) {
    const label = `[${i + 1}/${rawItems.length}]`;
    const item = validateMcqItem(rawItems[i]);

    if (!item) {
      invalidCount += 1;
      console.warn(
        `${label} SKIPPED invalid entry (requires prompt, >=2 options, model_answer).`,
      );
      continue;
    }

    const textToEmbed = [
      item.prompt,
      item.options.join(" | "),
      item.model_answer,
    ]
      .filter(Boolean)
      .join("\n");

    const embedding = await embedText(textToEmbed);
    const vectorLiteral = formatVectorLiteral(embedding);

    const dupMatch = await findDuplicateQuestion(
      supabase,
      embedding,
      vectorLiteral,
    );

    if (dupMatch && dupMatch.similarity > DUPLICATE_SIMILARITY_THRESHOLD) {
      duplicateCount += 1;
      console.log(
        `${label} SKIPPED duplicate (${(dupMatch.similarity * 100).toFixed(1)}% similar to ${dupMatch.id}): ${item.prompt.slice(0, 72)}`,
      );
      continue;
    }

    const matchedDoc = fuzzyMatchDoctrineDoc(
      item.source_reference,
      doctrineDocs,
    );

    if (!dryRun) {
      const { error: insertError } = await supabase.from("questions").insert({
        type: "mcq",
        prompt: item.prompt,
        options: item.options as Json,
        model_answer: item.model_answer,
        max_marks: item.max_marks,
        source_doc_id: matchedDoc?.id ?? null,
        source_reference: item.source_reference,
        status: "verified",
        fact_check_notes: "Imported via local MCQ JSON importer.",
        embedding: vectorLiteral,
        fsrs_state: createInitialFsrsState(),
      });

      if (insertError) {
        throw new Error(
          `Failed inserting item ${i + 1}: ${insertError.message}`,
        );
      }
    }

    insertedCount += 1;
    if (matchedDoc) {
      linkedDocCount += 1;
    }

    const docLabel = matchedDoc ? matchedDoc.title : "unlinked";
    console.log(
      `${label} ${dryRun ? "WOULD INSERT" : "INSERTED"} [doc: ${docLabel}]: ${item.prompt.slice(0, 72)}`,
    );
  }

  console.log(
    `\nDone${dryRun ? " (dry run)" : ""}! Total: ${rawItems.length} | Inserted: ${insertedCount} (${linkedDocCount} linked to doctrine_docs) | Skipped duplicates: ${duplicateCount} | Invalid: ${invalidCount}.`,
  );
}

main().catch((err) => {
  console.error("Fatal MCQ import error:", err);
  process.exit(1);
});
