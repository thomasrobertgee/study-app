import type { SupabaseClient } from "@supabase/supabase-js";
import {
  HIGH_YIELD_THRESHOLD,
  HIGH_YIELD_TOPICS,
  type ProbabilityTier,
} from "@/lib/study/exam-probabilities";
import type { Database, QuestionType } from "@/types/database";

export interface TrajectoryPoint {
  dateKey: string;
  label: string;
  rolling7d: number | null;
  rolling14d: number | null;
  attempts7d: number;
  attempts14d: number;
}

export type MasteryStatus = "weak" | "borderline" | "strong" | "untested";

export interface DoctrineMasteryItem {
  docId: string;
  title: string;
  category: string;
  verifiedQuestionCount: number;
  attemptCount: number;
  accuracyPercent: number | null;
  status: MasteryStatus;
}

export interface FormatBreakdownItem {
  type: QuestionType;
  label: string;
  attempts: number;
  accuracyPercent: number | null;
  avgScoreAwarded: number | null;
  avgMaxMarks: number | null;
}

export interface BlindSpotItem {
  tag: string;
  count: number;
  marksDropped: number;
}

export interface HighYieldReadiness {
  verifiedCount: number;
  testedCount: number;
  unaidedAttempts: number;
  accuracyPercent: number | null;
}

export interface HighYieldGapItem {
  topic: string;
  probability: ProbabilityTier;
  isTrending: boolean;
  verifiedCount: number;
}

export interface DashboardAnalyticsPayload {
  summary: {
    dueNow: number;
    verifiedBank: number;
    totalDocs: number;
    totalAttempts: number;
    unaidedAttempts: number;
    researchedAttempts: number;
    leechCount: number;
    rolling7dAccuracy: number | null;
  };
  highYieldReadiness: HighYieldReadiness;
  highYieldGaps: HighYieldGapItem[];
  trajectory: TrajectoryPoint[];
  doctrineMastery: DoctrineMasteryItem[];
  formatBreakdown: FormatBreakdownItem[];
  blindSpots: BlindSpotItem[];
  blindSpotSummary: string;
}

export function createEmptyDashboardAnalytics(): DashboardAnalyticsPayload {
  return {
    summary: {
      dueNow: 0,
      verifiedBank: 0,
      totalDocs: 0,
      totalAttempts: 0,
      unaidedAttempts: 0,
      researchedAttempts: 0,
      leechCount: 0,
      rolling7dAccuracy: null,
    },
    highYieldReadiness: {
      verifiedCount: 0,
      testedCount: 0,
      unaidedAttempts: 0,
      accuracyPercent: null,
    },
    highYieldGaps: [],
    trajectory: [],
    doctrineMastery: [],
    formatBreakdown: [
      {
        type: "mcq",
        label: "Multiple Choice",
        attempts: 0,
        accuracyPercent: null,
        avgScoreAwarded: null,
        avgMaxMarks: null,
      },
      {
        type: "fill_gap",
        label: "Fill-in-the-Gap",
        attempts: 0,
        accuracyPercent: null,
        avgScoreAwarded: null,
        avgMaxMarks: null,
      },
      {
        type: "short_answer",
        label: "Short Answer",
        attempts: 0,
        accuracyPercent: null,
        avgScoreAwarded: null,
        avgMaxMarks: null,
      },
    ],
    blindSpots: [],
    blindSpotSummary:
      "Complete short-answer and exam questions to identify recurring AI blind-spot tags.",
  };
}

function toDayStartUtcMs(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function formatShortDate(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString("en-AU", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

const DAY_MS = 24 * 60 * 60 * 1000;

export async function fetchDashboardAnalytics(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<DashboardAnalyticsPayload> {
  const [docsRes, questionsRes, progressRes, attemptsRes] = await Promise.all([
    supabase
      .from("doctrine_docs")
      .select("id, title, category")
      .order("title", { ascending: true }),
    supabase
      .from("questions")
      .select(
        "id, type, source_doc_id, status, exam_probability, is_trending, probability_topic",
      ),
    supabase
      .from("user_question_progress")
      .select("question_id, due_date, lapse_count")
      .eq("user_id", userId),
    supabase
      .from("study_attempts")
      .select(
        "id, question_id, score_awarded, max_marks, confidence, blind_spot_tags, created_at",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
  ]);

  const firstError =
    docsRes.error || questionsRes.error || progressRes.error || attemptsRes.error;
  if (firstError) {
    throw new Error(firstError.message);
  }

  const docs = docsRes.data ?? [];
  const questions = questionsRes.data ?? [];
  const progressRows = progressRes.data ?? [];
  const attempts = attemptsRes.data ?? [];

  const now = new Date();
  const nowIso = now.toISOString();
  const todayMs = toDayStartUtcMs(now);

  const verifiedQuestions = questions.filter((q) => q.status === "verified");
  const progressMap = new Map(progressRows.map((p) => [p.question_id, p]));

  let dueNow = 0;
  let leechCount = 0;
  for (const q of verifiedQuestions) {
    const progress = progressMap.get(q.id);
    if (!progress || progress.due_date <= nowIso) {
      dueNow += 1;
    }
    if (progress && progress.lapse_count >= 3) {
      leechCount += 1;
    }
  }

  const questionMap = new Map(questions.map((q) => [q.id, q]));

  // 1. Readiness Trajectory (last 30 UTC days, rolling 7-day & 14-day windows — unaided attempts only)
  const parsedAttempts = attempts.map((a) => ({
    ...a,
    dayMs: toDayStartUtcMs(new Date(a.created_at)),
    scoreNum: Number(a.score_awarded) || 0,
    maxNum: Number(a.max_marks) || 0,
  }));
  const unaidedAttempts = parsedAttempts.filter(
    (a) => a.confidence !== "researched",
  );
  const researchedAttemptsCount =
    parsedAttempts.length - unaidedAttempts.length;

  const trajectory: TrajectoryPoint[] = [];
  if (unaidedAttempts.length > 0) {
    for (let offset = 29; offset >= 0; offset -= 1) {
      const endMs = todayMs - offset * DAY_MS;
      const start7Ms = endMs - 6 * DAY_MS;
      const start14Ms = endMs - 13 * DAY_MS;

      let awarded7 = 0;
      let max7 = 0;
      let count7 = 0;
      let awarded14 = 0;
      let max14 = 0;
      let count14 = 0;

      for (const a of unaidedAttempts) {
        if (a.dayMs <= endMs && a.dayMs >= start14Ms) {
          awarded14 += a.scoreNum;
          max14 += a.maxNum;
          count14 += 1;
          if (a.dayMs >= start7Ms) {
            awarded7 += a.scoreNum;
            max7 += a.maxNum;
            count7 += 1;
          }
        }
      }

      trajectory.push({
        dateKey: formatDateKey(endMs),
        label: formatShortDate(endMs),
        rolling7d:
          max7 > 0 ? Math.round((awarded7 / max7) * 1000) / 10 : null,
        rolling14d:
          max14 > 0 ? Math.round((awarded14 / max14) * 1000) / 10 : null,
        attempts7d: count7,
        attempts14d: count14,
      });
    }
  }

  const latestRolling7d =
    trajectory.length > 0
      ? trajectory[trajectory.length - 1].rolling7d
      : null;

  // 2. Doctrine Mastery Heatmap (every uploaded doctrine_doc)
  const docVerifiedCounts = new Map<string, number>();
  for (const q of verifiedQuestions) {
    if (q.source_doc_id) {
      docVerifiedCounts.set(
        q.source_doc_id,
        (docVerifiedCounts.get(q.source_doc_id) ?? 0) + 1,
      );
    }
  }

  const docStats = new Map<
    string,
    { attempts: number; awarded: number; max: number }
  >();
  for (const a of unaidedAttempts) {
    const q = questionMap.get(a.question_id);
    const docId = q?.source_doc_id;
    if (!docId) {
      continue;
    }
    const cur = docStats.get(docId) ?? { attempts: 0, awarded: 0, max: 0 };
    cur.attempts += 1;
    cur.awarded += a.scoreNum;
    cur.max += a.maxNum;
    docStats.set(docId, cur);
  }

  const statusOrder: Record<MasteryStatus, number> = {
    weak: 0,
    borderline: 1,
    untested: 2,
    strong: 3,
  };

  const doctrineMastery: DoctrineMasteryItem[] = docs
    .map((doc) => {
      const stat = docStats.get(doc.id);
      const attemptCount = stat?.attempts ?? 0;
      const accuracyPercent =
        stat && stat.max > 0
          ? Math.round((stat.awarded / stat.max) * 1000) / 10
          : null;

      let status: MasteryStatus = "untested";
      if (accuracyPercent !== null && attemptCount > 0) {
        if (accuracyPercent < 70) {
          status = "weak";
        } else if (accuracyPercent < 85) {
          status = "borderline";
        } else {
          status = "strong";
        }
      }

      return {
        docId: doc.id,
        title: doc.title,
        category: doc.category,
        verifiedQuestionCount: docVerifiedCounts.get(doc.id) ?? 0,
        attemptCount,
        accuracyPercent,
        status,
      };
    })
    .sort((a, b) => {
      if (statusOrder[a.status] !== statusOrder[b.status]) {
        return statusOrder[a.status] - statusOrder[b.status];
      }
      if (a.accuracyPercent !== null && b.accuracyPercent !== null) {
        return a.accuracyPercent - b.accuracyPercent;
      }
      return a.title.localeCompare(b.title);
    });

  // 3. Format Breakdown (MCQ, Fill-in-the-Gap, Short Answer)
  const formatMeta: Array<{ type: QuestionType; label: string }> = [
    { type: "mcq", label: "Multiple Choice" },
    { type: "fill_gap", label: "Fill-in-the-Gap" },
    { type: "short_answer", label: "Short Answer" },
  ];

  const formatAgg = new Map<
    QuestionType,
    { attempts: number; awarded: number; max: number }
  >();
  for (const a of unaidedAttempts) {
    const q = questionMap.get(a.question_id);
    if (!q) {
      continue;
    }
    const cur = formatAgg.get(q.type) ?? { attempts: 0, awarded: 0, max: 0 };
    cur.attempts += 1;
    cur.awarded += a.scoreNum;
    cur.max += a.maxNum;
    formatAgg.set(q.type, cur);
  }

  const formatBreakdown: FormatBreakdownItem[] = formatMeta.map(
    ({ type, label }) => {
      const stat = formatAgg.get(type);
      if (!stat || stat.attempts === 0) {
        return {
          type,
          label,
          attempts: 0,
          accuracyPercent: null,
          avgScoreAwarded: null,
          avgMaxMarks: null,
        };
      }
      return {
        type,
        label,
        attempts: stat.attempts,
        accuracyPercent:
          stat.max > 0 ? Math.round((stat.awarded / stat.max) * 1000) / 10 : 0,
        avgScoreAwarded: Math.round((stat.awarded / stat.attempts) * 100) / 100,
        avgMaxMarks: Math.round((stat.max / stat.attempts) * 100) / 100,
      };
    },
  );

  // 4. AI Recurring Blind Spots (top 5 tags where marks are dropped)
  const tagAgg = new Map<
    string,
    { tag: string; count: number; marksDropped: number }
  >();
  for (const a of parsedAttempts) {
    const dropped = Math.max(0, a.maxNum - a.scoreNum);
    for (const rawTag of a.blind_spot_tags ?? []) {
      const cleanTag = rawTag.trim();
      if (!cleanTag) {
        continue;
      }
      const key = cleanTag.toLowerCase();
      const existing = tagAgg.get(key) ?? {
        tag: cleanTag,
        count: 0,
        marksDropped: 0,
      };
      existing.count += 1;
      existing.marksDropped =
        Math.round((existing.marksDropped + dropped) * 10) / 10;
      tagAgg.set(key, existing);
    }
  }

  const blindSpots = Array.from(tagAgg.values())
    .sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      return b.marksDropped - a.marksDropped;
    })
    .slice(0, 5);

  let blindSpotSummary =
    "No recurring blind-spot tags flagged yet — keep logging short-answer responses.";
  if (blindSpots.length === 1) {
    blindSpotSummary = `You drop marks most often on ${blindSpots[0].tag}.`;
  } else if (blindSpots.length >= 2) {
    blindSpotSummary = `You drop marks most often on ${blindSpots[0].tag} and ${blindSpots[1].tag}.`;
  }

  // 5. Ben Smyrk 2024 High-Yield Readiness (67%+) & Topic Gaps (0-1 verified questions)
  const highYieldQuestionIds = new Set<string>();
  const topicVerifiedCounts = new Map<string, number>();

  for (const q of verifiedQuestions) {
    if (
      q.exam_probability !== null &&
      q.exam_probability >= HIGH_YIELD_THRESHOLD
    ) {
      highYieldQuestionIds.add(q.id);
    }
    if (q.probability_topic) {
      topicVerifiedCounts.set(
        q.probability_topic,
        (topicVerifiedCounts.get(q.probability_topic) ?? 0) + 1,
      );
    }
  }

  let hyUnaidedCount = 0;
  let hyAwarded = 0;
  let hyMax = 0;
  const hyTestedIds = new Set<string>();

  for (const a of unaidedAttempts) {
    if (!highYieldQuestionIds.has(a.question_id)) {
      continue;
    }
    hyUnaidedCount += 1;
    hyAwarded += a.scoreNum;
    hyMax += a.maxNum;
    hyTestedIds.add(a.question_id);
  }

  const highYieldReadiness: HighYieldReadiness = {
    verifiedCount: highYieldQuestionIds.size,
    testedCount: hyTestedIds.size,
    unaidedAttempts: hyUnaidedCount,
    accuracyPercent:
      hyMax > 0 ? Math.round((hyAwarded / hyMax) * 1000) / 10 : null,
  };

  const highYieldGaps: HighYieldGapItem[] = HIGH_YIELD_TOPICS.map((item) => ({
    topic: item.topic,
    probability: item.probability,
    isTrending: item.isTrending,
    verifiedCount: topicVerifiedCounts.get(item.topic) ?? 0,
  }))
    .filter((item) => item.verifiedCount <= 1)
    .sort((a, b) => {
      if (b.probability !== a.probability) {
        return b.probability - a.probability;
      }
      if (b.isTrending !== a.isTrending) {
        return b.isTrending ? 1 : -1;
      }
      if (a.verifiedCount !== b.verifiedCount) {
        return a.verifiedCount - b.verifiedCount;
      }
      return a.topic.localeCompare(b.topic);
    });

  return {
    summary: {
      dueNow,
      verifiedBank: verifiedQuestions.length,
      totalDocs: docs.length,
      totalAttempts: parsedAttempts.length,
      unaidedAttempts: unaidedAttempts.length,
      researchedAttempts: researchedAttemptsCount,
      leechCount,
      rolling7dAccuracy: latestRolling7d,
    },
    highYieldReadiness,
    highYieldGaps,
    trajectory,
    doctrineMastery,
    formatBreakdown,
    blindSpots,
    blindSpotSummary,
  };
}
