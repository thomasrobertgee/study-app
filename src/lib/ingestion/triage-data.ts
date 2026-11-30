import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Database,
  DoctrineDoc,
  Question,
  QuestionStatus,
} from "@/types/database";

export type TriageQuestionItem = Omit<Question, "embedding"> & {
  matched_question?: Omit<Question, "embedding"> | null;
};

export type DoctrineDocSummary = DoctrineDoc & {
  chunk_count: number;
  verified_question_count: number;
  pending_question_count: number;
};

export interface TriageSnapshotPayload {
  counts: Record<QuestionStatus, number>;
  docs: DoctrineDocSummary[];
  outdated: TriageQuestionItem[];
  duplicates: TriageQuestionItem[];
  unverified: TriageQuestionItem[];
}

export const QUESTION_SELECT_COLUMNS =
  "id, type, prompt, options, model_answer, max_marks, source_doc_id, source_reference, status, fact_check_notes, suggested_rewrite, duplicate_of_id, duplicate_similarity, fact_check_citations, fsrs_state, due_date, lapse_count, exam_probability, is_trending, probability_topic, created_at, updated_at";

const TRIAGE_STATUSES: QuestionStatus[] = [
  "unverified",
  "outdated",
  "duplicate_review",
  "verified",
  "archived",
];

export function createEmptyTriageSnapshot(): TriageSnapshotPayload {
  return {
    counts: {
      unverified: 0,
      outdated: 0,
      duplicate_review: 0,
      verified: 0,
      archived: 0,
    },
    docs: [],
    outdated: [],
    duplicates: [],
    unverified: [],
  };
}

export async function fetchTriageSnapshot(
  supabase: SupabaseClient<Database>,
): Promise<TriageSnapshotPayload> {
  const [
    docsRes,
    chunksRes,
    docQuestionsRes,
    outdatedRes,
    duplicatesRes,
    unverifiedRes,
    ...countResponses
  ] = await Promise.all([
    supabase
      .from("doctrine_docs")
      .select("id, title, category, file_path, uploaded_at")
      .order("uploaded_at", { ascending: false }),
    supabase.from("doctrine_chunks").select("doc_id"),
    supabase
      .from("questions")
      .select("source_doc_id, status")
      .not("source_doc_id", "is", null),
    supabase
      .from("questions")
      .select(QUESTION_SELECT_COLUMNS)
      .eq("status", "outdated")
      .order("created_at", { ascending: false }),
    supabase
      .from("questions")
      .select(QUESTION_SELECT_COLUMNS)
      .eq("status", "duplicate_review")
      .order("created_at", { ascending: false }),
    supabase
      .from("questions")
      .select(QUESTION_SELECT_COLUMNS)
      .eq("status", "unverified")
      .order("created_at", { ascending: false }),
    ...TRIAGE_STATUSES.map((status) =>
      supabase
        .from("questions")
        .select("id", { count: "exact", head: true })
        .eq("status", status),
    ),
  ]);

  const firstError =
    docsRes.error ||
    chunksRes.error ||
    docQuestionsRes.error ||
    outdatedRes.error ||
    duplicatesRes.error ||
    unverifiedRes.error;

  if (firstError) {
    throw new Error(firstError.message);
  }

  const chunkCountMap = new Map<string, number>();
  for (const row of chunksRes.data ?? []) {
    chunkCountMap.set(row.doc_id, (chunkCountMap.get(row.doc_id) ?? 0) + 1);
  }

  const verifiedCountMap = new Map<string, number>();
  const pendingCountMap = new Map<string, number>();
  for (const row of docQuestionsRes.data ?? []) {
    if (!row.source_doc_id) {
      continue;
    }
    if (row.status === "verified") {
      verifiedCountMap.set(
        row.source_doc_id,
        (verifiedCountMap.get(row.source_doc_id) ?? 0) + 1,
      );
    } else if (
      row.status === "unverified" ||
      row.status === "outdated" ||
      row.status === "duplicate_review"
    ) {
      pendingCountMap.set(
        row.source_doc_id,
        (pendingCountMap.get(row.source_doc_id) ?? 0) + 1,
      );
    }
  }

  const docs: DoctrineDocSummary[] = (docsRes.data ?? []).map((doc) => ({
    ...doc,
    chunk_count: chunkCountMap.get(doc.id) ?? 0,
    verified_question_count: verifiedCountMap.get(doc.id) ?? 0,
    pending_question_count: pendingCountMap.get(doc.id) ?? 0,
  }));

  const duplicatesRaw = (duplicatesRes.data ?? []) as Array<
    Omit<Question, "embedding">
  >;
  const matchedIds = Array.from(
    new Set(
      duplicatesRaw
        .map((q) => q.duplicate_of_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const matchedMap = new Map<string, Omit<Question, "embedding">>();
  if (matchedIds.length > 0) {
    const { data: matchedRows } = await supabase
      .from("questions")
      .select(QUESTION_SELECT_COLUMNS)
      .in("id", matchedIds);
    for (const row of matchedRows ?? []) {
      matchedMap.set(row.id, row);
    }
  }

  const duplicates: TriageQuestionItem[] = duplicatesRaw.map((item) => ({
    ...item,
    matched_question: item.duplicate_of_id
      ? (matchedMap.get(item.duplicate_of_id) ?? null)
      : null,
  }));

  const snapshot = createEmptyTriageSnapshot();
  TRIAGE_STATUSES.forEach((status, idx) => {
    snapshot.counts[status] = countResponses[idx]?.count ?? 0;
  });

  snapshot.docs = docs;
  snapshot.outdated = (outdatedRes.data ?? []) as TriageQuestionItem[];
  snapshot.duplicates = duplicates;
  snapshot.unverified = (unverifiedRes.data ?? []) as TriageQuestionItem[];

  return snapshot;
}
