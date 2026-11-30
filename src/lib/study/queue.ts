import type { SupabaseClient } from "@supabase/supabase-js";
import { HIGH_YIELD_THRESHOLD } from "@/lib/study/exam-probabilities";
import {
  deriveQuestionOrigin,
  type QuestionOriginInfo,
} from "@/lib/study/question-origin";
import type {
  Database,
  FactCheckCitation,
  Json,
  Question,
  QuestionType,
} from "@/types/database";

export type { QuestionOriginInfo };

export type StudyMode = "daily" | "sprint" | "leech";

export interface StudyCard {
  id: string;
  type: QuestionType;
  prompt: string;
  options: string[] | null;
  max_marks: number;
  source_reference: string;
  due_date: string;
  lapse_count: number;
  exam_probability: number | null;
  is_trending: boolean;
  probability_topic: string | null;
  origin: QuestionOriginInfo;
}

export interface StudyTypeCounts {
  all: number;
  mcq: number;
  fill_gap: number;
  short_answer: number;
}

export interface StudyModeCounts {
  dailyDue: number;
  sprintDue: number;
  leechCount: number;
  totalVerified: number;
  highYieldCount: number;
  typeCounts: StudyTypeCounts;
}

export interface StudyDocFilter {
  id: string;
  title: string;
  category: string;
}

export interface CitedDoctrineChunk {
  id: string;
  doc_id: string;
  doc_title: string;
  doc_category: string;
  page_number: number;
  content: string;
  similarity: number | null;
}

interface VerifiedQuestionRow {
  id: string;
  type: QuestionType;
  prompt: string;
  options: Json | null;
  max_marks: number;
  source_doc_id: string | null;
  source_reference: string;
  fact_check_notes: string;
  exam_probability: number | null;
  is_trending: boolean;
  probability_topic: string | null;
  created_at: string;
  updated_at: string;
}

interface MergedStudyQuestion extends VerifiedQuestionRow {
  due_date: string;
  lapse_count: number;
  isDue: boolean;
  isNew: boolean;
}

function sanitizeStudyCard(row: MergedStudyQuestion): StudyCard {
  const options = Array.isArray(row.options)
    ? row.options.filter((v): v is string => typeof v === "string")
    : null;

  return {
    id: row.id,
    type: row.type,
    prompt: row.prompt,
    options: options && options.length > 0 ? options : null,
    max_marks: row.max_marks,
    source_reference: row.source_reference,
    due_date: row.due_date,
    lapse_count: row.lapse_count,
    exam_probability: row.exam_probability,
    is_trending: row.is_trending,
    probability_topic: row.probability_topic,
    origin: deriveQuestionOrigin(row),
  };
}

const PAGE_SIZE = 1000;

async function fetchAllVerifiedQuestions(
  supabase: SupabaseClient<Database>,
): Promise<VerifiedQuestionRow[]> {
  const allRows: VerifiedQuestionRow[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("questions")
      .select(
        "id, type, prompt, options, max_marks, source_doc_id, source_reference, fact_check_notes, exam_probability, is_trending, probability_topic, created_at, updated_at",
      )
      .eq("status", "verified")
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(error.message);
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

async function fetchAllUserProgress(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<Array<{ question_id: string; due_date: string; lapse_count: number }>> {
  const allRows: Array<{
    question_id: string;
    due_date: string;
    lapse_count: number;
  }> = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("user_question_progress")
      .select("question_id, due_date, lapse_count")
      .eq("user_id", userId)
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(error.message);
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

async function fetchUserMergedQuestions(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<MergedStudyQuestion[]> {
  const nowIso = new Date().toISOString();

  const [questions, progressRows] = await Promise.all([
    fetchAllVerifiedQuestions(supabase),
    fetchAllUserProgress(supabase, userId),
  ]);

  const progressMap = new Map(
    progressRows.map((p) => [p.question_id, p]),
  );

  return questions.map((q) => {
    const progress = progressMap.get(q.id);
    const dueDate = progress ? progress.due_date : q.created_at;
    const lapseCount = progress ? progress.lapse_count : 0;
    const isDue = !progress || progress.due_date <= nowIso;

    return {
      ...q,
      due_date: dueDate,
      lapse_count: lapseCount,
      isDue,
      isNew: !progress,
    };
  });
}

function isHighYieldQuestion(q: Pick<VerifiedQuestionRow, "exam_probability">): boolean {
  return q.exam_probability !== null && q.exam_probability >= HIGH_YIELD_THRESHOLD;
}

function compareYieldThenDue(a: MergedStudyQuestion, b: MergedStudyQuestion): number {
  const probDiff = (b.exam_probability ?? -1) - (a.exam_probability ?? -1);
  if (probDiff !== 0) {
    return probDiff;
  }
  const trendDiff = (b.is_trending ? 1 : 0) - (a.is_trending ? 1 : 0);
  if (trendDiff !== 0) {
    return trendDiff;
  }
  return a.due_date.localeCompare(b.due_date);
}

function computeModeCounts(
  merged: MergedStudyQuestion[],
  scopedForTypes: MergedStudyQuestion[] = merged,
  highYieldOnly: boolean = false,
): StudyModeCounts {
  const dailyDue = merged.filter((q) => q.isDue).length;
  const leechCount = merged.filter((q) => q.lapse_count >= 3).length;
  const highYieldCount = scopedForTypes.filter(isHighYieldQuestion).length;
  const effectiveForTypes = highYieldOnly
    ? scopedForTypes.filter(isHighYieldQuestion)
    : scopedForTypes;

  return {
    dailyDue,
    sprintDue: Math.min(8, dailyDue),
    leechCount,
    totalVerified: merged.length,
    highYieldCount,
    typeCounts: {
      all: effectiveForTypes.length,
      mcq: effectiveForTypes.filter((q) => q.type === "mcq").length,
      fill_gap: effectiveForTypes.filter((q) => q.type === "fill_gap").length,
      short_answer: effectiveForTypes.filter((q) => q.type === "short_answer")
        .length,
    },
  };
}

export async function getStudyModeCounts(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<StudyModeCounts> {
  const merged = await fetchUserMergedQuestions(supabase, userId);
  return computeModeCounts(merged);
}

export async function loadStudyQueue(
  supabase: SupabaseClient<Database>,
  options: {
    userId: string;
    mode: StudyMode;
    typeFilter?: "all" | QuestionType;
    highYieldOnly?: boolean;
    includeEarly?: boolean;
    docId?: string | null;
  },
): Promise<{
  mode: StudyMode;
  typeFilter: "all" | QuestionType;
  highYieldOnly: boolean;
  counts: StudyModeCounts;
  cards: StudyCard[];
  docFilter: StudyDocFilter | null;
}> {
  const {
    userId,
    mode,
    typeFilter = "all",
    highYieldOnly = false,
    includeEarly = false,
    docId = null,
  } = options;

  const [merged, docRow] = await Promise.all([
    fetchUserMergedQuestions(supabase, userId),
    docId
      ? supabase
          .from("doctrine_docs")
          .select("id, title, category")
          .eq("id", docId)
          .maybeSingle()
          .then((res) => res.data ?? null)
      : Promise.resolve<StudyDocFilter | null>(null),
  ]);
  let counts = computeModeCounts(merged, merged, highYieldOnly);

  let docFilter: StudyDocFilter | null = null;
  if (docRow) {
    docFilter = docRow;
    const docAllCards = merged.filter((q) => q.source_doc_id === docId);
    counts = computeModeCounts(merged, docAllCards, highYieldOnly);

    let docCards = highYieldOnly
      ? docAllCards.filter(isHighYieldQuestion)
      : docAllCards;
    if (typeFilter !== "all" && mode === "daily") {
      docCards = docCards.filter((q) => q.type === typeFilter);
    }

    const dueDocCards = docCards.filter((q) => q.isDue).sort(compareYieldThenDue);
    const selected = includeEarly
      ? [...docCards].sort(compareYieldThenDue).slice(0, 30)
      : dueDocCards.slice(0, 30);

    return {
      mode,
      typeFilter,
      highYieldOnly,
      counts,
      cards: selected.map(sanitizeStudyCard),
      docFilter,
    };
  }

  if (mode === "leech") {
    const leeches = merged
      .filter((q) => q.lapse_count >= 3)
      .sort((a, b) => {
        if (b.lapse_count !== a.lapse_count) {
          return b.lapse_count - a.lapse_count;
        }
        return compareYieldThenDue(a, b);
      })
      .slice(0, 30);

    return {
      mode,
      typeFilter,
      highYieldOnly,
      counts,
      cards: leeches.map(sanitizeStudyCard),
      docFilter,
    };
  }

  const yieldScoped = highYieldOnly
    ? merged.filter(isHighYieldQuestion)
    : merged;

  if (mode === "sprint") {
    const pool = includeEarly ? yieldScoped : yieldScoped.filter((q) => q.isDue);
    const objectives = pool
      .filter((q) => q.type === "mcq" || q.type === "fill_gap")
      .sort(compareYieldThenDue)
      .slice(0, 8);

    const combined = [...objectives];
    if (combined.length < 8) {
      const shorts = pool
        .filter((q) => q.type === "short_answer")
        .sort((a, b) => {
          const probDiff =
            (b.exam_probability ?? -1) - (a.exam_probability ?? -1);
          if (probDiff !== 0) {
            return probDiff;
          }
          const trendDiff = (b.is_trending ? 1 : 0) - (a.is_trending ? 1 : 0);
          if (trendDiff !== 0) {
            return trendDiff;
          }
          if (a.max_marks !== b.max_marks) {
            return a.max_marks - b.max_marks;
          }
          return a.due_date.localeCompare(b.due_date);
        })
        .slice(0, 8 - combined.length);
      combined.push(...shorts);
    }

    return {
      mode,
      typeFilter,
      highYieldOnly,
      counts,
      cards: combined.map(sanitizeStudyCard),
      docFilter,
    };
  }

  // Daily Review: filter by High Yield + exact questions.type enum, then sort by probability & trending first
  const typedPool =
    typeFilter === "all"
      ? yieldScoped
      : yieldScoped.filter((q) => q.type === typeFilter);
  const dailyPool = includeEarly
    ? typedPool
    : typedPool.filter((q) => q.isDue);

  const dailyCards = [...dailyPool].sort(compareYieldThenDue).slice(0, 40);

  return {
    mode,
    typeFilter,
    highYieldOnly,
    counts,
    cards: dailyCards.map(sanitizeStudyCard),
    docFilter,
  };
}

export async function fetchCitedDoctrineChunks(
  supabase: SupabaseClient<Database>,
  question: Pick<Question, "id" | "fact_check_citations" | "source_doc_id"> & {
    embedding?: string | null;
  },
): Promise<CitedDoctrineChunk[]> {
  const rawCitations = Array.isArray(question.fact_check_citations)
    ? (question.fact_check_citations as unknown as FactCheckCitation[])
    : [];

  const chunkIds = rawCitations
    .map((c) => (typeof c?.chunk_id === "string" ? c.chunk_id : ""))
    .filter(Boolean);

  if (chunkIds.length > 0) {
    const { data: chunkRows } = await supabase
      .from("doctrine_chunks")
      .select("id, doc_id, page_number, content")
      .in("id", chunkIds);

    if (chunkRows && chunkRows.length > 0) {
      const docIds = Array.from(new Set(chunkRows.map((c) => c.doc_id)));
      const { data: docRows } = await supabase
        .from("doctrine_docs")
        .select("id, title, category")
        .in("id", docIds);

      const docMap = new Map(
        (docRows ?? []).map((doc) => [doc.id, doc]),
      );
      const similarityMap = new Map(
        rawCitations.map((c) => [c.chunk_id, c.similarity ?? null]),
      );
      const orderMap = new Map(chunkIds.map((id, idx) => [id, idx]));

      return [...chunkRows]
        .sort(
          (a, b) => (orderMap.get(a.id) ?? 99) - (orderMap.get(b.id) ?? 99),
        )
        .map((chunk) => {
          const doc = docMap.get(chunk.doc_id);
          return {
            id: chunk.id,
            doc_id: chunk.doc_id,
            doc_title: doc?.title ?? "Official Doctrine",
            doc_category: doc?.category ?? "Doctrine",
            page_number: chunk.page_number,
            content: chunk.content,
            similarity: similarityMap.get(chunk.id) ?? null,
          };
        });
    }
  }

  // Fallback 1: indexed source_doc_id chunks (avoids pulling the 768-dim embedding vector)
  if (question.source_doc_id) {
    const [docRes, chunksRes] = await Promise.all([
      supabase
        .from("doctrine_docs")
        .select("id, title, category")
        .eq("id", question.source_doc_id)
        .maybeSingle(),
      supabase
        .from("doctrine_chunks")
        .select("id, doc_id, page_number, content")
        .eq("doc_id", question.source_doc_id)
        .order("page_number", { ascending: true })
        .limit(2),
    ]);

    if (chunksRes.data && chunksRes.data.length > 0) {
      return chunksRes.data.map((chunk) => ({
        id: chunk.id,
        doc_id: chunk.doc_id,
        doc_title: docRes.data?.title ?? "Official Doctrine",
        doc_category: docRes.data?.category ?? "Doctrine",
        page_number: chunk.page_number,
        content: chunk.content,
        similarity: null,
      }));
    }
  }

  // Fallback 2: lazily load question embedding for vector search only if needed
  let queryEmbedding = question.embedding ?? null;
  if (!queryEmbedding) {
    const { data: embeddingRow } = await supabase
      .from("questions")
      .select("embedding")
      .eq("id", question.id)
      .maybeSingle();
    queryEmbedding = embeddingRow?.embedding ?? null;
  }

  if (queryEmbedding) {
    const { data: matched } = await supabase.rpc("match_doctrine_chunks", {
      query_embedding: queryEmbedding,
      match_threshold: 0.35,
      match_count: 3,
      filter_category: null,
    });

    if (matched && matched.length > 0) {
      return matched.map((m) => ({
        id: m.id,
        doc_id: m.doc_id,
        doc_title: m.doc_title,
        doc_category: m.doc_category,
        page_number: m.page_number,
        content: m.content,
        similarity: m.similarity,
      }));
    }
  }

  return [];
}
