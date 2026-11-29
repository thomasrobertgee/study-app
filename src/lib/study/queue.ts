import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Database,
  FactCheckCitation,
  Json,
  Question,
  QuestionType,
} from "@/types/database";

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
}

export interface StudyModeCounts {
  dailyDue: number;
  sprintDue: number;
  leechCount: number;
  totalVerified: number;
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
  created_at: string;
}

interface MergedStudyQuestion extends VerifiedQuestionRow {
  due_date: string;
  lapse_count: number;
  isDue: boolean;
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
  };
}

async function fetchUserMergedQuestions(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<MergedStudyQuestion[]> {
  const nowIso = new Date().toISOString();

  const [questionsRes, progressRes] = await Promise.all([
    supabase
      .from("questions")
      .select(
        "id, type, prompt, options, max_marks, source_doc_id, source_reference, created_at",
      )
      .eq("status", "verified"),
    supabase
      .from("user_question_progress")
      .select("question_id, due_date, lapse_count")
      .eq("user_id", userId),
  ]);

  const firstError = questionsRes.error || progressRes.error;
  if (firstError) {
    throw new Error(firstError.message);
  }

  const progressMap = new Map(
    (progressRes.data ?? []).map((p) => [p.question_id, p]),
  );

  return (questionsRes.data ?? []).map((q) => {
    const progress = progressMap.get(q.id);
    const dueDate = progress ? progress.due_date : q.created_at;
    const lapseCount = progress ? progress.lapse_count : 0;
    const isDue = !progress || progress.due_date <= nowIso;

    return {
      ...q,
      due_date: dueDate,
      lapse_count: lapseCount,
      isDue,
    };
  });
}

function computeModeCounts(
  merged: MergedStudyQuestion[],
): StudyModeCounts {
  const dailyDue = merged.filter((q) => q.isDue).length;
  const leechCount = merged.filter((q) => q.lapse_count >= 3).length;

  return {
    dailyDue,
    sprintDue: Math.min(8, dailyDue),
    leechCount,
    totalVerified: merged.length,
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
    includeEarly?: boolean;
    docId?: string | null;
  },
): Promise<{
  mode: StudyMode;
  counts: StudyModeCounts;
  cards: StudyCard[];
  docFilter: StudyDocFilter | null;
}> {
  const {
    userId,
    mode,
    typeFilter = "all",
    includeEarly = false,
    docId = null,
  } = options;

  const merged = await fetchUserMergedQuestions(supabase, userId);
  const counts = computeModeCounts(merged);

  const byDueDateAsc = (a: MergedStudyQuestion, b: MergedStudyQuestion) =>
    a.due_date.localeCompare(b.due_date);

  let docFilter: StudyDocFilter | null = null;
  if (docId) {
    const { data: docRow } = await supabase
      .from("doctrine_docs")
      .select("id, title, category")
      .eq("id", docId)
      .maybeSingle();

    if (docRow) {
      docFilter = docRow;
      let docCards = merged.filter((q) => q.source_doc_id === docId);
      if (typeFilter !== "all" && mode === "daily") {
        docCards = docCards.filter((q) => q.type === typeFilter);
      }

      const dueDocCards = docCards.filter((q) => q.isDue).sort(byDueDateAsc);
      const selected =
        dueDocCards.length > 0
          ? dueDocCards.slice(0, 30)
          : [...docCards].sort(byDueDateAsc).slice(0, 30);

      return {
        mode,
        counts,
        cards: selected.map(sanitizeStudyCard),
        docFilter,
      };
    }
  }

  if (mode === "leech") {
    const leeches = merged
      .filter((q) => q.lapse_count >= 3)
      .sort((a, b) => {
        if (b.lapse_count !== a.lapse_count) {
          return b.lapse_count - a.lapse_count;
        }
        return byDueDateAsc(a, b);
      })
      .slice(0, 30);

    return {
      mode,
      counts,
      cards: leeches.map(sanitizeStudyCard),
      docFilter,
    };
  }

  if (mode === "sprint") {
    const pool = includeEarly ? merged : merged.filter((q) => q.isDue);
    const objectives = pool
      .filter((q) => q.type === "mcq" || q.type === "fill_gap")
      .sort(byDueDateAsc)
      .slice(0, 8);

    const combined = [...objectives];
    if (combined.length < 8) {
      const shorts = pool
        .filter((q) => q.type === "short_answer")
        .sort((a, b) => {
          if (a.max_marks !== b.max_marks) {
            return a.max_marks - b.max_marks;
          }
          return byDueDateAsc(a, b);
        })
        .slice(0, 8 - combined.length);
      combined.push(...shorts);
    }

    return {
      mode,
      counts,
      cards: combined.map(sanitizeStudyCard),
      docFilter,
    };
  }

  // Daily Review: per-user due cards ordered by due_date
  let dailyPool = includeEarly ? merged : merged.filter((q) => q.isDue);
  if (typeFilter !== "all") {
    dailyPool = dailyPool.filter((q) => q.type === typeFilter);
  }

  const dailyCards = [...dailyPool].sort(byDueDateAsc).slice(0, 40);

  return {
    mode,
    counts,
    cards: dailyCards.map(sanitizeStudyCard),
    docFilter,
  };
}

export async function fetchCitedDoctrineChunks(
  supabase: SupabaseClient<Database>,
  question: Pick<
    Question,
    "fact_check_citations" | "embedding" | "source_doc_id"
  >,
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

  // Fallback 1: vector search using question embedding
  if (question.embedding) {
    const { data: matched } = await supabase.rpc("match_doctrine_chunks", {
      query_embedding: question.embedding,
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

  // Fallback 2: source_doc_id chunks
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

  return [];
}
