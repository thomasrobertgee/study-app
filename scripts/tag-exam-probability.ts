import "./load-env";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { embedTexts, getEmbeddingModel } from "@/lib/ai/gemini";
import {
  HIGH_YIELD_TOPICS,
  PROBABILITY_TIERS,
  SMYRK_PROBABILITY_TOPICS,
  type ExamProbabilityTopic,
} from "@/lib/study/exam-probabilities";
import type { Database } from "@/types/database";

interface CliOptions {
  dryRun: boolean;
}

interface VerifiedQuestionInput {
  id: string;
  prompt: string;
  model_answer: string;
  source_reference: string;
  source_doc_id: string | null;
  embedding: string | null;
}

interface MatchCandidate {
  topic: ExamProbabilityTopic;
  cosine: number;
  primaryHits: string[];
  secondaryHits: string[];
  combinedScore: number;
}

const PRIMARY_KEYWORD_BONUS = 0.3;
const SECONDARY_KEYWORD_BONUS = 0.18;
const MIN_COSINE_WITH_PRIMARY_KW = 0.36;
const MIN_COSINE_WITH_SECONDARY_KW = 0.45;
const MIN_COSINE_SEMANTIC_ONLY = 0.68;
const PAGE_SIZE = 1000;
const UPDATE_CONCURRENCY = 10;

function printUsage() {
  console.log(
    [
      "Usage: npm run tag-probability [-- --dry-run]",
      "",
      "Options:",
      "  --dry-run   Compute Ben Smyrk 2024 tier matches & High-Yield Gap Report without writing to Supabase",
      "  --help, -h  Show this help message",
    ].join("\n"),
  );
}

function parseCliOptions(argv: string[]): CliOptions {
  let dryRun = false;
  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { dryRun };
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

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildKeywordRegex(keyword: string): RegExp {
  const normalized = keyword.trim().toLowerCase();
  const escaped = escapeRegex(normalized);
  // Prevent "section 32a" from matching "section 32aa", and "section 54" from matching "section 54a".
  if (/(section|sec|s\.?)\s*\d+a?$/i.test(normalized) && !normalized.endsWith("aa")) {
    return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i");
  }
  return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i");
}

const COMPILED_TOPICS = SMYRK_PROBABILITY_TOPICS.map((topic) => ({
  topic,
  keywordPatterns: topic.keywords.map((kw) => ({
    kw,
    regex: buildKeywordRegex(kw),
  })),
}));

async function fetchAllVerifiedQuestionsForTagging(
  supabase: SupabaseClient<Database>,
): Promise<VerifiedQuestionInput[]> {
  // Deliberately omit exam_probability / is_trending / probability_topic here
  // so --dry-run succeeds even before the SQL migration is applied.
  const rows: VerifiedQuestionInput[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("questions")
      .select("id, prompt, model_answer, source_reference, source_doc_id, embedding")
      .eq("status", "verified")
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Failed to fetch verified questions: ${error.message}`);
    }

    const batch = (data ?? []) as VerifiedQuestionInput[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return rows;
}

function findBestTopicMatch(
  primaryText: string,
  secondaryText: string,
  questionVector: number[],
  topicVectors: number[][],
): MatchCandidate | null {
  const candidates: MatchCandidate[] = [];

  for (let idx = 0; idx < COMPILED_TOPICS.length; idx += 1) {
    const { topic, keywordPatterns } = COMPILED_TOPICS[idx];
    const primaryHits: string[] = [];
    const secondaryHits: string[] = [];

    for (const { kw, regex } of keywordPatterns) {
      if (regex.test(primaryText)) {
        primaryHits.push(kw);
      } else if (regex.test(secondaryText)) {
        secondaryHits.push(kw);
      }
    }

    const cosine = cosineSimilarity(questionVector, topicVectors[idx]);
    const hasPrimary = primaryHits.length > 0;
    const hasSecondary = secondaryHits.length > 0;

    const qualified =
      (hasPrimary && cosine >= MIN_COSINE_WITH_PRIMARY_KW) ||
      (hasSecondary && cosine >= MIN_COSINE_WITH_SECONDARY_KW) ||
      cosine >= MIN_COSINE_SEMANTIC_ONLY;

    if (!qualified) {
      continue;
    }

    const kwBonus = hasPrimary
      ? PRIMARY_KEYWORD_BONUS + Math.min(0.06, (primaryHits.length - 1) * 0.02)
      : hasSecondary
        ? SECONDARY_KEYWORD_BONUS
        : 0;

    candidates.push({
      topic,
      cosine,
      primaryHits,
      secondaryHits,
      combinedScore: cosine + kwBonus,
    });
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => {
    const diff = b.combinedScore - a.combinedScore;
    if (Math.abs(diff) > 0.02) {
      return diff;
    }
    if (b.topic.probability !== a.topic.probability) {
      return b.topic.probability - a.topic.probability;
    }
    if (b.topic.isTrending !== a.topic.isTrending) {
      return b.topic.isTrending ? 1 : -1;
    }
    return b.cosine - a.cosine;
  });

  return candidates[0];
}

async function main() {
  const options = parseCliOptions(process.argv.slice(2));
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in .env.local.",
    );
  }

  const supabase = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  console.log(
    `[tag-probability] Mode: ${options.dryRun ? "DRY RUN (no DB writes)" : "LIVE UPDATE"}`,
  );
  console.log(
    `[tag-probability] Embedding model: ${getEmbeddingModel()} (${SMYRK_PROBABILITY_TOPICS.length} Smyrk 2024 topics)`,
  );

  const [questions, docsRes] = await Promise.all([
    fetchAllVerifiedQuestionsForTagging(supabase),
    supabase.from("doctrine_docs").select("id, title, category"),
  ]);

  if (docsRes.error) {
    throw new Error(`Failed to fetch doctrine_docs: ${docsRes.error.message}`);
  }

  const docTitleMap = new Map(
    (docsRes.data ?? []).map((doc) => [doc.id, `${doc.category} ${doc.title}`]),
  );

  console.log(
    `[tag-probability] Loaded ${questions.length} verified questions. Embedding ${SMYRK_PROBABILITY_TOPICS.length} topic anchors...`,
  );

  const topicTexts = SMYRK_PROBABILITY_TOPICS.map(
    (t) => `${t.topic}: ${t.description}`,
  );
  const topicVectors = await embedTexts(topicTexts, 5);

  const missingEmbeddingIndices: number[] = [];
  const questionVectors: Array<number[] | null> = questions.map((q, idx) => {
    const parsed = parseVectorString(q.embedding);
    if (!parsed) {
      missingEmbeddingIndices.push(idx);
    }
    return parsed;
  });

  if (missingEmbeddingIndices.length > 0) {
    console.log(
      `[tag-probability] Computing embeddings in-memory for ${missingEmbeddingIndices.length} question(s) missing stored vectors...`,
    );
    const missingTexts = missingEmbeddingIndices.map((idx) => {
      const q = questions[idx];
      return `${q.prompt}\n${q.source_reference}`.trim();
    });
    const computedVectors = await embedTexts(missingTexts, 5);
    missingEmbeddingIndices.forEach((qIdx, pos) => {
      questionVectors[qIdx] = computedVectors[pos];
    });
  }

  const topicCounts = new Map<string, number>();
  for (const t of SMYRK_PROBABILITY_TOPICS) {
    topicCounts.set(t.topic, 0);
  }

  const tierSamples = new Map<number | "untagged", Array<{
    prompt: string;
    topic: string | null;
    cosine: number;
    kw: string[];
    isTrending: boolean;
  }>>();

  const tierCounts = new Map<number | "untagged", number>([
    [100, 0],
    [83, 0],
    [67, 0],
    [50, 0],
    [33, 0],
    [17, 0],
    ["untagged", 0],
  ]);

  const assignments: Array<{
    id: string;
    exam_probability: number | null;
    is_trending: boolean;
    probability_topic: string | null;
  }> = [];

  for (let i = 0; i < questions.length; i += 1) {
    const q = questions[i];
    const vec = questionVectors[i];
    if (!vec) {
      continue;
    }

    const docLabel = q.source_doc_id ? (docTitleMap.get(q.source_doc_id) ?? "") : "";
    const primaryText = `${q.prompt}\n${q.source_reference}\n${docLabel}`.toLowerCase();
    const secondaryText = (q.model_answer ?? "").toLowerCase();

    const match = findBestTopicMatch(
      primaryText,
      secondaryText,
      vec,
      topicVectors,
    );

    if (match) {
      const { topic, cosine, primaryHits, secondaryHits } = match;
      tierCounts.set(topic.probability, (tierCounts.get(topic.probability) ?? 0) + 1);
      topicCounts.set(topic.topic, (topicCounts.get(topic.topic) ?? 0) + 1);

      const list = tierSamples.get(topic.probability) ?? [];
      if (list.length < 3) {
        list.push({
          prompt: q.prompt.replace(/\s+/g, " ").slice(0, 95),
          topic: topic.topic,
          cosine,
          kw: primaryHits.length > 0 ? primaryHits : secondaryHits,
          isTrending: topic.isTrending,
        });
        tierSamples.set(topic.probability, list);
      }

      assignments.push({
        id: q.id,
        exam_probability: topic.probability,
        is_trending: topic.isTrending,
        probability_topic: topic.topic,
      });
    } else {
      tierCounts.set("untagged", (tierCounts.get("untagged") ?? 0) + 1);
      const list = tierSamples.get("untagged") ?? [];
      if (list.length < 3) {
        list.push({
          prompt: q.prompt.replace(/\s+/g, " ").slice(0, 95),
          topic: null,
          cosine: 0,
          kw: [],
          isTrending: false,
        });
        tierSamples.set("untagged", list);
      }

      assignments.push({
        id: q.id,
        exam_probability: null,
        is_trending: false,
        probability_topic: null,
      });
    }
  }

  console.log("\n=== Ben Smyrk 2024 Probability Tier Breakdown ===");
  for (const tier of PROBABILITY_TIERS) {
    const count = tierCounts.get(tier) ?? 0;
    console.log(`\nTier ${tier}%: ${count} question(s)`);
    for (const s of tierSamples.get(tier) ?? []) {
      const trendTag = s.isTrending ? " [Trending]" : "";
      const kwInfo = s.kw.length > 0 ? `kw=[${s.kw.slice(0, 2).join(", ")}]` : "semantic";
      console.log(
        `  - ${s.topic}${trendTag} (cos=${s.cosine.toFixed(3)}, ${kwInfo}): "${s.prompt}..."`,
      );
    }
  }
  const untaggedCount = tierCounts.get("untagged") ?? 0;
  console.log(`\nUntagged: ${untaggedCount} question(s)`);
  for (const s of tierSamples.get("untagged") ?? []) {
    console.log(`  - "${s.prompt}..."`);
  }

  const highYieldGaps = HIGH_YIELD_TOPICS.map((topic) => ({
    topic,
    count: topicCounts.get(topic.topic) ?? 0,
  }))
    .filter((item) => item.count <= 1)
    .sort((a, b) => {
      if (b.topic.probability !== a.topic.probability) {
        return b.topic.probability - a.topic.probability;
      }
      if (b.topic.isTrending !== a.topic.isTrending) {
        return b.topic.isTrending ? 1 : -1;
      }
      if (a.count !== b.count) {
        return a.count - b.count;
      }
      return a.topic.topic.localeCompare(b.topic.topic);
    });

  console.log(
    `\n=== High-Yield Gap Report (67%-100% topics with 0 or 1 verified questions: ${highYieldGaps.length}/${HIGH_YIELD_TOPICS.length}) ===`,
  );
  if (highYieldGaps.length === 0) {
    console.log("  All 67%-100% Smyrk topics have 2+ verified questions.");
  } else {
    for (const gap of highYieldGaps) {
      const trendLabel = gap.topic.isTrending ? " [TRENDING]" : "";
      console.log(
        `  - ${gap.topic.probability}%${trendLabel} | ${gap.count} Q | ${gap.topic.topic}`,
      );
    }
  }

  if (options.dryRun) {
    console.log("\n[tag-probability] Dry run complete. No database changes made.");
    return;
  }

  console.log(`\n[tag-probability] Writing ${assignments.length} row(s) to Supabase...`);
  let nextIdx = 0;
  let updated = 0;

  async function worker() {
    while (true) {
      const idx = nextIdx;
      nextIdx += 1;
      if (idx >= assignments.length) {
        return;
      }
      const item = assignments[idx];
      const { error } = await supabase
        .from("questions")
        .update({
          exam_probability: item.exam_probability,
          is_trending: item.is_trending,
          probability_topic: item.probability_topic,
        })
        .eq("id", item.id);

      if (error) {
        throw new Error(
          `Failed updating question ${item.id}: ${error.message}`,
        );
      }
      updated += 1;
    }
  }

  const workers = Array.from(
    { length: Math.min(UPDATE_CONCURRENCY, Math.max(1, assignments.length)) },
    () => worker(),
  );
  await Promise.all(workers);

  const taggedCount = assignments.length - untaggedCount;
  console.log(
    `[tag-probability] Complete. Updated ${updated} verified questions (${taggedCount} tagged, ${untaggedCount} untagged).`,
  );
}

main().catch((err) => {
  console.error("[tag-probability] Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
