import "./load-env";

import { createHash, randomUUID } from "crypto";
import fs from "fs/promises";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  embedText,
  embedTexts,
  formatVectorLiteral,
  getEmbeddingModel,
} from "@/lib/ai/gemini";
import {
  classifyStudyDocument,
  extractStructuredQuestions,
  factCheckQuestionAgainstDoctrine,
  type DocumentClassification,
} from "@/lib/ai/question-pipeline";
import { createInitialFsrsState } from "@/lib/fsrs/scheduler";
import { chunkDoctrinePages } from "@/lib/ingestion/chunker";
import {
  extractDocumentFromBuffer,
  type ExtractedDocument,
} from "@/lib/ingestion/extractors";
import type {
  Database,
  DoctrineCategory,
  Json,
  MatchDoctrineChunkRow,
  MatchQuestionRow,
} from "@/types/database";

const STUDY_MATERIAL_DIR = path.resolve(process.cwd(), "study-material");
const PROCESSED_MANIFEST_PATH = path.join(STUDY_MATERIAL_DIR, ".processed.json");
const STORAGE_BUCKET = "doctrine-pdfs";
const SUPPORTED_EXTENSIONS = new Set([".pdf", ".docx", ".txt", ".csv"]);
const DUPLICATE_SIMILARITY_THRESHOLD = 0.88;
const DOCTRINE_MATCH_THRESHOLD = 0.35;
const INGEST_LLM_MODEL = "gemini-3.5-flash-lite";

interface ProcessedRecord {
  hash: string;
  classification: DocumentClassification;
  category: DoctrineCategory;
  title: string;
  processedAt: string;
  summary: string;
}

type ProcessedManifest = Record<string, ProcessedRecord>;

interface ClassifiedCandidate {
  absolutePath: string;
  relativePath: string;
  filename: string;
  hash: string;
  buffer: Buffer;
  extracted: ExtractedDocument;
  classification: DocumentClassification;
  category: DoctrineCategory;
  title: string;
  reason: string;
}

function toPosixPath(value: string): string {
  return value.split(path.sep).join("/");
}

function sanitizeSegment(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function getMimeType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx"))
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (lower.endsWith(".csv")) return "text/csv";
  return "text/plain";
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

async function loadProcessedManifest(): Promise<ProcessedManifest> {
  try {
    const raw = await fs.readFile(PROCESSED_MANIFEST_PATH, "utf-8");
    const parsed = JSON.parse(raw) as ProcessedManifest;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function saveProcessedManifest(
  manifest: ProcessedManifest,
): Promise<void> {
  await fs.mkdir(STUDY_MATERIAL_DIR, { recursive: true });
  await fs.writeFile(
    PROCESSED_MANIFEST_PATH,
    JSON.stringify(manifest, null, 2),
    "utf-8",
  );
}

async function collectStudyFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.toLowerCase() === "excluded") {
        console.log(`Skipping excluded folder: ${entry.name}/`);
        continue;
      }
      const nested = await collectStudyFiles(fullPath);
      files.push(...nested);
    } else if (entry.isFile()) {
      if (/smyrk.*probability.*chart/i.test(entry.name)) {
        console.log(`Skipping reference chart: ${entry.name}`);
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        files.push(fullPath);
      } else {
        console.log(`Skipping unsupported file: ${entry.name}`);
      }
    }
  }

  return files.sort();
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

async function findMatchingDoctrineChunks(
  supabase: SupabaseClient<Database>,
  embedding: number[],
  vectorLiteral: string,
): Promise<MatchDoctrineChunkRow[]> {
  const { data, error } = await supabase.rpc("match_doctrine_chunks", {
    query_embedding: vectorLiteral,
    match_threshold: DOCTRINE_MATCH_THRESHOLD,
    match_count: 5,
    filter_category: null,
  });

  if (!error) {
    return data ?? [];
  }

  // Fallback if service_role RPC grant migration hasn't been applied yet
  const [chunksRes, docsRes] = await Promise.all([
    supabase
      .from("doctrine_chunks")
      .select("id, doc_id, page_number, content, embedding"),
    supabase.from("doctrine_docs").select("id, title, category"),
  ]);

  if (chunksRes.error) {
    throw new Error(`Doctrine chunk query failed: ${chunksRes.error.message}`);
  }

  const docMap = new Map(
    (docsRes.data ?? []).map((doc) => [doc.id, doc]),
  );

  const scored: MatchDoctrineChunkRow[] = [];
  for (const chunk of chunksRes.data ?? []) {
    const vec = parseVectorString(chunk.embedding);
    if (!vec) continue;
    const sim = cosineSimilarity(embedding, vec);
    if (sim >= DOCTRINE_MATCH_THRESHOLD) {
      const doc = docMap.get(chunk.doc_id);
      scored.push({
        id: chunk.id,
        doc_id: chunk.doc_id,
        doc_title: doc?.title ?? "Official Doctrine",
        doc_category: doc?.category ?? "Other",
        page_number: chunk.page_number,
        content: chunk.content,
        similarity: sim,
      });
    }
  }

  return scored.sort((a, b) => b.similarity - a.similarity).slice(0, 5);
}

async function processDoctrineCandidate(
  supabase: SupabaseClient<Database>,
  item: ClassifiedCandidate,
  indexLabel: string,
): Promise<string> {
  const chunks = chunkDoctrinePages(item.extracted.pages, {
    targetWords: 500,
    overlapWords: 80,
  });

  if (chunks.length === 0) {
    throw new Error(`No chunks produced from ${item.relativePath}`);
  }

  const embeddings = await embedTexts(chunks.map((c) => c.content));
  const safeName = sanitizeSegment(item.filename) || "doctrine-file";
  const storagePath = `${sanitizeSegment(item.category) || "general"}/${Date.now()}-${randomUUID().slice(0, 8)}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, item.buffer, {
      contentType: getMimeType(item.filename),
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Storage upload failed: ${uploadError.message}`);
  }

  const { data: docRow, error: docError } = await supabase
    .from("doctrine_docs")
    .insert({
      title: item.title,
      category: item.category,
      file_path: storagePath,
    })
    .select("id")
    .single();

  if (docError || !docRow) {
    await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
    throw new Error(
      `doctrine_docs insert failed: ${docError?.message ?? "Unknown error"}`,
    );
  }

  const chunkRows = chunks.map((chunk, idx) => ({
    doc_id: docRow.id,
    page_number: chunk.pageNumber,
    content: chunk.content,
    embedding: formatVectorLiteral(embeddings[idx]),
  }));

  const BATCH_SIZE = 100;
  for (let i = 0; i < chunkRows.length; i += BATCH_SIZE) {
    const batch = chunkRows.slice(i, i + BATCH_SIZE);
    const { error: chunkErr } = await supabase
      .from("doctrine_chunks")
      .insert(batch);

    if (chunkErr) {
      await supabase.from("doctrine_docs").delete().eq("id", docRow.id);
      await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
      throw new Error(`doctrine_chunks insert failed: ${chunkErr.message}`);
    }
  }

  const summary = `${item.extracted.pages.length} pages, ${chunks.length} chunks saved`;
  console.log(
    `${indexLabel} Saved official_doctrine "${item.relativePath}" [${item.category}] -> ${summary}`,
  );
  return summary;
}

async function processQuestionsCandidate(
  supabase: SupabaseClient<Database>,
  item: ClassifiedCandidate,
  indexLabel: string,
): Promise<string> {
  const extractedQuestions = await extractStructuredQuestions(
    item.extracted.rawText,
    item.filename,
    INGEST_LLM_MODEL,
  );

  if (extractedQuestions.length === 0) {
    console.log(
      `${indexLabel} No structured questions parsed from "${item.relativePath}"`,
    );
    return "0 questions extracted";
  }

  const counts = {
    verified: 0,
    outdated: 0,
    duplicate_review: 0,
    unverified: 0,
  };

  for (const q of extractedQuestions) {
    const embedding = await embedText(
      [q.prompt, q.options ? q.options.join(" | ") : "", q.model_answer]
        .filter(Boolean)
        .join("\n"),
    );
    const vectorLiteral = formatVectorLiteral(embedding);

    const dupMatch = await findDuplicateQuestion(
      supabase,
      embedding,
      vectorLiteral,
    );

    if (dupMatch && dupMatch.similarity > DUPLICATE_SIMILARITY_THRESHOLD) {
      const { error } = await supabase.from("questions").insert({
        type: q.type,
        prompt: q.prompt,
        options: q.options as Json,
        model_answer: q.model_answer,
        max_marks: q.max_marks,
        source_reference: q.source_reference,
        status: "duplicate_review",
        duplicate_of_id: dupMatch.id,
        duplicate_similarity: dupMatch.similarity,
        fact_check_notes: `Flagged as potential duplicate (${(dupMatch.similarity * 100).toFixed(1)}% cosine similarity) of existing question ${dupMatch.id}.`,
        embedding: vectorLiteral,
        fsrs_state: createInitialFsrsState(),
      });

      if (error) {
        throw new Error(`questions insert failed: ${error.message}`);
      }
      counts.duplicate_review += 1;
      continue;
    }

    const matchedChunks = await findMatchingDoctrineChunks(
      supabase,
      embedding,
      vectorLiteral,
    );
    const factCheck = await factCheckQuestionAgainstDoctrine(
      q,
      matchedChunks,
      INGEST_LLM_MODEL,
    );

    const { error } = await supabase.from("questions").insert({
      type: q.type,
      prompt: q.prompt,
      options: q.options as Json,
      model_answer: q.model_answer,
      max_marks: q.max_marks,
      source_doc_id: factCheck.source_doc_id,
      source_reference: factCheck.source_reference,
      status: factCheck.status,
      fact_check_notes: factCheck.fact_check_notes,
      suggested_rewrite: factCheck.suggested_rewrite as Json,
      fact_check_citations: factCheck.citations as Json,
      embedding: vectorLiteral,
      fsrs_state: createInitialFsrsState(),
    });

    if (error) {
      throw new Error(`questions insert failed: ${error.message}`);
    }
    counts[factCheck.status] += 1;
  }

  const summary = `${extractedQuestions.length} extracted (${counts.verified} verified, ${counts.outdated} outdated, ${counts.duplicate_review} duplicate_review, ${counts.unverified} unverified)`;
  console.log(
    `${indexLabel} Saved past_questions "${item.relativePath}" -> ${summary}`,
  );
  return summary;
}

async function main() {
  const forceReingest = process.argv.includes("--force");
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

  await fs.mkdir(STUDY_MATERIAL_DIR, { recursive: true });
  const allFilePaths = await collectStudyFiles(STUDY_MATERIAL_DIR);

  if (allFilePaths.length === 0) {
    console.log(
      "No PDF, DOCX, TXT, or CSV files found in study-material/. Drop files there and run `npm run ingest`.",
    );
    return;
  }

  const supabase = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const manifest = await loadProcessedManifest();
  const pendingFiles: Array<{
    absolutePath: string;
    relativePath: string;
    filename: string;
    hash: string;
    buffer: Buffer;
  }> = [];

  for (const absolutePath of allFilePaths) {
    const relativePath = toPosixPath(
      path.relative(STUDY_MATERIAL_DIR, absolutePath),
    );
    const buffer = await fs.readFile(absolutePath);
    const hash = createHash("sha256").update(buffer).digest("hex");

    const existing = manifest[relativePath];
    if (!forceReingest && existing && existing.hash === hash) {
      console.log(`Skipped (already processed): ${relativePath}`);
      continue;
    }

    pendingFiles.push({
      absolutePath,
      relativePath,
      filename: path.basename(absolutePath),
      hash,
      buffer,
    });
  }

  if (pendingFiles.length === 0) {
    console.log(
      "All files in study-material/ are already processed (pass --force to re-ingest).",
    );
    return;
  }

  const total = pendingFiles.length;
  console.log(
    `\nUsing LLM: ${INGEST_LLM_MODEL} | Embeddings: ${getEmbeddingModel()}`,
  );
  console.log(`=== Pass 1/3: Auto-Classifying ${total} file(s) ===`);

  const classified: ClassifiedCandidate[] = [];
  for (let i = 0; i < pendingFiles.length; i += 1) {
    const item = pendingFiles[i];
    const label = `[${i + 1}/${total}]`;
    try {
      const extracted = await extractDocumentFromBuffer(
        item.filename,
        item.buffer,
        { ocrModel: INGEST_LLM_MODEL },
      );
      const result = await classifyStudyDocument(
        item.filename,
        item.relativePath,
        extracted.rawText,
        INGEST_LLM_MODEL,
      );

      console.log(
        `${label} Classified ${item.relativePath} as ${result.classification} (${result.category}) — ${result.reason}`,
      );

      classified.push({
        ...item,
        extracted,
        classification: result.classification,
        category: result.category,
        title: result.title,
        reason: result.reason,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`${label} Failed classifying ${item.relativePath}: ${msg}`);
    }
  }

  const doctrineFiles = classified.filter(
    (c) => c.classification === "official_doctrine",
  );
  const questionFiles = classified.filter(
    (c) => c.classification === "past_questions",
  );

  console.log(
    `\n=== Pass 2/3: Ingesting ${doctrineFiles.length} Official Doctrine file(s) ===`,
  );
  let doctrineSucceeded = 0;
  for (let i = 0; i < doctrineFiles.length; i += 1) {
    const item = doctrineFiles[i];
    const label = `[${i + 1}/${doctrineFiles.length}]`;
    try {
      const summary = await processDoctrineCandidate(supabase, item, label);
      manifest[item.relativePath] = {
        hash: item.hash,
        classification: item.classification,
        category: item.category,
        title: item.title,
        processedAt: new Date().toISOString(),
        summary,
      };
      await saveProcessedManifest(manifest);
      doctrineSucceeded += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`${label} Error ingesting ${item.relativePath}: ${msg}`);
    }
  }

  console.log(
    `\n=== Pass 3/3: Processing ${questionFiles.length} Past Questions file(s) ===`,
  );
  let questionsSucceeded = 0;
  for (let i = 0; i < questionFiles.length; i += 1) {
    const item = questionFiles[i];
    const label = `[${i + 1}/${questionFiles.length}]`;
    try {
      const summary = await processQuestionsCandidate(supabase, item, label);
      manifest[item.relativePath] = {
        hash: item.hash,
        classification: item.classification,
        category: item.category,
        title: item.title,
        processedAt: new Date().toISOString(),
        summary,
      };
      await saveProcessedManifest(manifest);
      questionsSucceeded += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`${label} Error processing ${item.relativePath}: ${msg}`);
    }
  }

  console.log(
    `\nDone! Official doctrine processed: ${doctrineSucceeded}/${doctrineFiles.length} | Past question files processed: ${questionsSucceeded}/${questionFiles.length}.`,
  );
  console.log(
    "Open /ingestion on desktop to review any outdated or duplicate_review questions in Triage.",
  );
}

main().catch((err) => {
  console.error("Fatal ingestion error:", err);
  process.exit(1);
});
