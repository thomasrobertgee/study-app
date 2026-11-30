import "./load-env";

import fs from "fs/promises";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { embedText, embedTexts } from "@/lib/ai/gemini";
import {
  factCheckQuestionAgainstDoctrine,
  type ExtractedQuestion,
} from "@/lib/ai/question-pipeline";
import { chunkDoctrinePages } from "@/lib/ingestion/chunker";
import { extractPdfPages } from "@/lib/ingestion/extractors";
import type {
  Database,
  Json,
  MatchDoctrineChunkRow,
  Question,
} from "@/types/database";

const EXCLUDED_DIR = path.resolve(process.cwd(), "study-material", "Excluded");
const RECHECK_LLM_MODEL = "gemini-3.5-flash-lite";
const EXPLICIT_FERG_REGEX = /\bferg\b|field emergency response guide|\bp597\b/i;
const REGS_KEYWORD_REGEX =
  /\breg(?:ulation)?s?\b|\bs\.?r\.?\s*68\b|prohibitions?\s+on\s+members|discredit|indictable\s+offen[cs]e|appeals?\s+commission|general\s+order\s+book|fitness\s+for\s+duty|selling\s+of\s+shifts/i;

// Semantic FERG detection thresholds by current status
const SEMANTIC_FERG_VERIFIED_MIN_SIM = 0.76;
const SEMANTIC_FERG_VERIFIED_MAX_OFFICIAL = 0.76;
const SEMANTIC_FERG_VERIFIED_MARGIN = 0.05;

const SEMANTIC_FERG_UNVERIFIED_MIN_SIM = 0.72;
const SEMANTIC_FERG_UNVERIFIED_MARGIN = 0.02;

// Unverified FRV Regulations candidate thresholds
const REGS_DIRECT_MIN_SIM = 0.64;
const REGS_MAX_GAP_TO_TOP_OFFICIAL = 0.05;
const REGS_KEYWORD_MIN_SIM = 0.55;

interface InMemoryChunk {
  label: string;
  pageNumber: number;
  content: string;
  vec: number[];
}

interface OfficialChunkWithVec {
  row: Omit<MatchDoctrineChunkRow, "similarity">;
  vec: number[];
  isRegs: boolean;
}

interface FergArchivalCandidate {
  question: Question;
  reasonType: "explicit" | "semantic";
  bestFergSim: number | null;
  bestOfficialSim: number | null;
  bestFergPage: number | null;
  nextNotes: string;
}

interface RegsRecheckResult {
  question: Question;
  bestRegsSim: number;
  outcomeStatus: "verified" | "outdated" | "unverified";
  sourceDocId: string | null;
  sourceReference: string;
  factCheckNotes: string;
  suggestedRewrite: Json;
  citations: Json;
}

function printUsage() {
  console.log(
    [
      "Usage: npm run recheck-ferg-and-regs [-- --dry-run]",
      "",
      "Options:",
      "  --dry-run   Analyse and print summary without modifying Supabase",
      "  --help, -h  Show this help message",
    ].join("\n"),
  );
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

async function fetchAllDoctrineDocs(supabase: SupabaseClient<Database>) {
  const { data, error } = await supabase
    .from("doctrine_docs")
    .select("id, title, category, file_path");
  if (error) {
    throw new Error(`Failed to load doctrine_docs: ${error.message}`);
  }
  return data ?? [];
}

async function fetchAllDoctrineChunks(supabase: SupabaseClient<Database>) {
  const allRows: Array<{
    id: string;
    doc_id: string;
    page_number: number;
    content: string;
    embedding: string;
  }> = [];
  const PAGE_SIZE = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("doctrine_chunks")
      .select("id, doc_id, page_number, content, embedding")
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Failed to load doctrine_chunks: ${error.message}`);
    }

    const batch = data ?? [];
    allRows.push(...batch);
    if (batch.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return allRows;
}

async function fetchTargetQuestions(
  supabase: SupabaseClient<Database>,
): Promise<Question[]> {
  const allRows: Question[] = [];
  const PAGE_SIZE = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("questions")
      .select("*")
      .in("status", ["verified", "unverified"])
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Failed to load questions: ${error.message}`);
    }

    const batch = data ?? [];
    allRows.push(...batch);
    if (batch.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return allRows;
}

async function buildInMemoryFergChunks(): Promise<InMemoryChunk[]> {
  let entries;
  try {
    entries = await fs.readdir(EXCLUDED_DIR, { withFileTypes: true });
  } catch {
    throw new Error(`Excluded directory not found at "${EXCLUDED_DIR}".`);
  }

  const pdfNames = entries
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".pdf"))
    .map((e) => e.name)
    .sort();

  if (pdfNames.length === 0) {
    throw new Error(`No PDF files found inside "${EXCLUDED_DIR}".`);
  }

  const allInMemory: InMemoryChunk[] = [];
  for (const name of pdfNames) {
    const filePath = path.join(EXCLUDED_DIR, name);
    const buf = await fs.readFile(filePath);
    const pages = await extractPdfPages(buf);
    const chunks = chunkDoctrinePages(pages, {
      targetWords: 500,
      overlapWords: 80,
    });
    console.log(
      `Extracted ${name}: ${pages.length} pages, ${chunks.length} chunks (in-memory only — NOT saved to Supabase).`,
    );
    const embeddings = await embedTexts(
      chunks.map((c) => c.content),
      5,
    );

    for (let i = 0; i < chunks.length; i += 1) {
      allInMemory.push({
        label: name,
        pageNumber: chunks[i].pageNumber,
        content: chunks[i].content,
        vec: embeddings[i],
      });
    }
  }

  return allInMemory;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printUsage();
    return;
  }
  const dryRun = args.includes("--dry-run");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey || !geminiKey) {
    console.error("Missing required environment variables in .env.local.");
    process.exit(1);
  }

  const supabase = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  console.log(
    `=== FERG Cleanup & FRV Regulations Re-Check${dryRun ? " [DRY RUN]" : ""} ===`,
  );

  // 1. Chunk & embed Excluded/ FERG PDF strictly in memory
  const fergChunks = await buildInMemoryFergChunks();

  // 2. Load official doctrine docs + chunks + verified/unverified questions
  const [docs, rawChunks, targetQuestions] = await Promise.all([
    fetchAllDoctrineDocs(supabase),
    fetchAllDoctrineChunks(supabase),
    fetchTargetQuestions(supabase),
  ]);

  const docMap = new Map(docs.map((d) => [d.id, d]));
  const regsDocs = docs.filter(
    (d) =>
      /regulations/i.test(d.title) || /regulations/i.test(d.file_path ?? ""),
  );

  if (regsDocs.length === 0) {
    throw new Error(
      'Could not find FRV (General) Regulations 2020 in doctrine_docs. Run "npm run ingest" first.',
    );
  }
  const regsDocIds = new Set(regsDocs.map((d) => d.id));
  console.log(
    `Found FRV Regulations doctrine doc(s): ${regsDocs.map((d) => `"${d.title}"`).join(", ")}`,
  );

  const officialChunks: OfficialChunkWithVec[] = [];
  for (const chunk of rawChunks) {
    const vec = parseVectorString(chunk.embedding);
    if (!vec) continue;
    const doc = docMap.get(chunk.doc_id);
    officialChunks.push({
      row: {
        id: chunk.id,
        doc_id: chunk.doc_id,
        doc_title: doc?.title ?? "Official Doctrine",
        doc_category: doc?.category ?? "Other",
        page_number: chunk.page_number,
        content: chunk.content,
      },
      vec,
      isRegs: regsDocIds.has(chunk.doc_id),
    });
  }

  const regsChunks = officialChunks.filter((c) => c.isRegs);
  console.log(
    `Loaded ${officialChunks.length} official doctrine chunks (${regsChunks.length} from FRV Regulations) and ${targetQuestions.length} verified/unverified questions.`,
  );

  // 3. Evaluate FERG exclusion across all verified + unverified questions
  const fergCandidates: FergArchivalCandidate[] = [];
  const remainingUnverified: Array<{
    q: Question;
    vec: number[];
    bestOfficialSim: number;
  }> = [];

  for (const q of targetQuestions) {
    const options = Array.isArray(q.options)
      ? q.options.filter((v): v is string => typeof v === "string")
      : null;

    let qVec = parseVectorString(q.embedding);
    if (!qVec) {
      qVec = await embedText(
        [q.prompt, options ? options.join(" | ") : "", q.model_answer]
          .filter(Boolean)
          .join("\n"),
      );
    }

    const combinedText = [q.prompt, q.model_answer, q.source_reference]
      .filter(Boolean)
      .join(" ");

    let bestFergSim = 0;
    let bestFergPage: number | null = null;
    for (const fc of fergChunks) {
      const sim = cosineSimilarity(qVec, fc.vec);
      if (sim > bestFergSim) {
        bestFergSim = sim;
        bestFergPage = fc.pageNumber;
      }
    }

    let bestOfficialSim = 0;
    for (const oc of officialChunks) {
      const sim = cosineSimilarity(qVec, oc.vec);
      if (sim > bestOfficialSim) {
        bestOfficialSim = sim;
      }
    }

    const explicitMatch = EXPLICIT_FERG_REGEX.test(combinedText);
    const semanticMatch =
      !explicitMatch &&
      (q.status === "verified"
        ? bestFergSim >= SEMANTIC_FERG_VERIFIED_MIN_SIM &&
          bestOfficialSim < SEMANTIC_FERG_VERIFIED_MAX_OFFICIAL &&
          bestFergSim - bestOfficialSim >= SEMANTIC_FERG_VERIFIED_MARGIN
        : bestFergSim >= SEMANTIC_FERG_UNVERIFIED_MIN_SIM &&
          bestFergSim - bestOfficialSim >= SEMANTIC_FERG_UNVERIFIED_MARGIN);

    if (explicitMatch || semanticMatch) {
      const reasonTag = explicitMatch
        ? `[Archived: References outdated FERG (Field Emergency Response Guide); FERG sim ${(bestFergSim * 100).toFixed(1)}% vs official doctrine ${(bestOfficialSim * 100).toFixed(1)}%.]`
        : `[Archived: Strong semantic match to outdated FERG (${(bestFergSim * 100).toFixed(1)}%, p. ${bestFergPage ?? "?"}) vs official doctrine (${(bestOfficialSim * 100).toFixed(1)}%).]`;

      const nextNotes = q.fact_check_notes?.trim()
        ? `${q.fact_check_notes.trim()}\n\n${reasonTag}`
        : reasonTag;

      fergCandidates.push({
        question: q,
        reasonType: explicitMatch ? "explicit" : "semantic",
        bestFergSim,
        bestOfficialSim,
        bestFergPage,
        nextNotes,
      });
      continue;
    }

    if (q.status === "unverified") {
      remainingUnverified.push({ q, vec: qVec, bestOfficialSim });
    }
  }

  // 4. Re-check remaining unverified questions that match FRV (General) Regulations 2020
  const regsCandidates: Array<{
    q: Question;
    vec: number[];
    bestRegsSim: number;
  }> = [];

  for (const item of remainingUnverified) {
    let bestRegsSim = 0;
    for (const rc of regsChunks) {
      const sim = cosineSimilarity(item.vec, rc.vec);
      if (sim > bestRegsSim) {
        bestRegsSim = sim;
      }
    }

    const combinedText = [
      item.q.prompt,
      item.q.model_answer,
      item.q.source_reference,
    ]
      .filter(Boolean)
      .join(" ");
    const hasKeyword = REGS_KEYWORD_REGEX.test(combinedText);
    const closeToTopOfficial =
      item.bestOfficialSim - bestRegsSim <= REGS_MAX_GAP_TO_TOP_OFFICIAL;

    if (
      (bestRegsSim >= REGS_DIRECT_MIN_SIM && closeToTopOfficial) ||
      (hasKeyword && bestRegsSim >= REGS_KEYWORD_MIN_SIM)
    ) {
      regsCandidates.push({
        q: item.q,
        vec: item.vec,
        bestRegsSim,
      });
    }
  }

  console.log(
    `Found ${regsCandidates.length} unverified candidate(s) matching FRV (General) Regulations 2020 for AI fact-checking (${RECHECK_LLM_MODEL})...`,
  );

  const regsResults: RegsRecheckResult[] = [];
  for (let i = 0; i < regsCandidates.length; i += 1) {
    const { q, vec, bestRegsSim } = regsCandidates[i];
    const top5Regs: MatchDoctrineChunkRow[] = regsChunks
      .map((rc) => ({
        ...rc.row,
        similarity: cosineSimilarity(vec, rc.vec),
      }))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 5);

    const options = Array.isArray(q.options)
      ? q.options.filter((v): v is string => typeof v === "string")
      : null;

    const extractedShape: ExtractedQuestion = {
      type: q.type,
      prompt: q.prompt,
      options,
      model_answer: q.model_answer,
      max_marks: q.max_marks,
      source_reference: q.source_reference,
    };

    const outcome = await factCheckQuestionAgainstDoctrine(
      extractedShape,
      top5Regs,
      RECHECK_LLM_MODEL,
    );

    regsResults.push({
      question: q,
      bestRegsSim,
      outcomeStatus: outcome.status,
      sourceDocId: outcome.source_doc_id,
      sourceReference: outcome.source_reference,
      factCheckNotes: outcome.fact_check_notes,
      suggestedRewrite: outcome.suggested_rewrite as Json,
      citations: outcome.citations as Json,
    });
  }

  // 5. Apply DB changes if live run
  if (!dryRun) {
    for (const fc of fergCandidates) {
      const { error } = await supabase
        .from("questions")
        .update({
          status: "archived",
          fact_check_notes: fc.nextNotes,
        })
        .eq("id", fc.question.id);
      if (error) {
        throw new Error(
          `Failed archiving FERG question ${fc.question.id}: ${error.message}`,
        );
      }
    }

    for (const rr of regsResults) {
      if (rr.outcomeStatus === "unverified") {
        continue;
      }
      const { error } = await supabase
        .from("questions")
        .update({
          status: rr.outcomeStatus,
          source_doc_id: rr.sourceDocId,
          source_reference: rr.sourceReference,
          fact_check_notes: rr.factCheckNotes,
          suggested_rewrite: rr.suggestedRewrite,
          fact_check_citations: rr.citations,
        })
        .eq("id", rr.question.id);
      if (error) {
        throw new Error(
          `Failed updating FRV Regs question ${rr.question.id}: ${error.message}`,
        );
      }
    }
  }

  // 6. Print structured summary
  const fergVerified = fergCandidates.filter(
    (c) => c.question.status === "verified",
  );
  const fergUnverified = fergCandidates.filter(
    (c) => c.question.status === "unverified",
  );
  const fergExplicit = fergCandidates.filter((c) => c.reasonType === "explicit");
  const fergSemantic = fergCandidates.filter((c) => c.reasonType === "semantic");

  console.log("\n=== SUMMARY: FERG EXCLUSION CHECK ===");
  console.log(
    `Total flagged for archive: ${fergCandidates.length} (${fergVerified.length} verified, ${fergUnverified.length} unverified)`,
  );
  console.log(
    `Breakdown: ${fergExplicit.length} explicit FERG mentions | ${fergSemantic.length} semantic-only FERG matches`,
  );

  if (fergCandidates.length > 0) {
    console.log("\nSample FERG archival candidates:");
    for (const sample of fergCandidates.slice(0, 8)) {
      console.log(
        `  - [${sample.question.status}] (${sample.reasonType}, FERG ${((sample.bestFergSim ?? 0) * 100).toFixed(1)}% vs official ${((sample.bestOfficialSim ?? 0) * 100).toFixed(1)}%) ${sample.question.prompt.replace(/\s+/g, " ").slice(0, 100)}`,
      );
    }
    if (fergSemantic.length > 0 && fergCandidates.slice(0, 8).every((s) => s.reasonType === "explicit")) {
      console.log("\nSample semantic-only FERG candidates:");
      for (const sample of fergSemantic.slice(0, 4)) {
        console.log(
          `  - [${sample.question.status}] (semantic, FERG ${((sample.bestFergSim ?? 0) * 100).toFixed(1)}% vs official ${((sample.bestOfficialSim ?? 0) * 100).toFixed(1)}%) ${sample.question.prompt.replace(/\s+/g, " ").slice(0, 100)}`,
        );
      }
    }
  }

  const promotedVerified = regsResults.filter(
    (r) => r.outcomeStatus === "verified",
  );
  const flaggedOutdated = regsResults.filter(
    (r) => r.outcomeStatus === "outdated",
  );
  const stayedUnverified = regsResults.filter(
    (r) => r.outcomeStatus === "unverified",
  );

  console.log("\n=== SUMMARY: FRV (GENERAL) REGULATIONS 2020 RE-CHECK ===");
  console.log(`Unverified candidates evaluated: ${regsResults.length}`);
  console.log(`  -> Promoted to verified: ${promotedVerified.length}`);
  console.log(`  -> Flagged as outdated (rewrite attached): ${flaggedOutdated.length}`);
  console.log(`  -> Remained unverified: ${stayedUnverified.length}`);

  if (promotedVerified.length > 0 || flaggedOutdated.length > 0) {
    console.log("\nPromoted / outdated sample questions:");
    for (const sample of [...promotedVerified, ...flaggedOutdated].slice(0, 8)) {
      console.log(
        `  - [${sample.outcomeStatus}] (regs sim ${(sample.bestRegsSim * 100).toFixed(1)}%, ref: ${sample.sourceReference}) ${sample.question.prompt.replace(/\s+/g, " ").slice(0, 100)}`,
      );
    }
  }

  console.log(
    `\n${dryRun ? "Dry run complete — NO changes were written to Supabase." : "Live run complete — Supabase updated successfully."}`,
  );
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
