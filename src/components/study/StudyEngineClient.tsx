"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flag,
  Flame,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
  Zap,
} from "lucide-react";
import { useFeedbackModal } from "@/components/feedback/FeedbackProvider";
import {
  DoctrineReferenceList,
  MobileDoctrineDrawer,
} from "@/components/study/DoctrineReferencePanel";
import { ExamProbabilityBadge } from "@/components/study/ExamProbabilityBadge";
import { QuestionOriginBadge } from "@/components/study/QuestionOriginBadge";
import { VoiceDictationButton } from "@/components/study/VoiceDictationButton";
import type {
  CitedDoctrineChunk,
  StudyCard,
  StudyDocFilter,
  StudyMode,
  StudyModeCounts,
} from "@/lib/study/queue";
import type { ConfidenceLevel, QuestionType } from "@/types/database";

interface SubmitResult {
  attemptId: string;
  isCorrect: boolean;
  scoreAwarded: number;
  maxMarks: number;
  percentage: number;
  pointsHit: string[];
  pointsMissed: string[];
  blindSpotTags: string[];
  feedback: string;
  memoryHook: string | null;
  modelAnswer: string;
  sourceReference: string;
  confidence?: ConfidenceLevel;
  fsrs: {
    ratingLabel: "Again" | "Hard" | "Good" | "Easy";
    nextDueDate: string;
    intervalLabel: string;
    lapseCount: number;
  };
  doctrineChunks: CitedDoctrineChunk[];
}

interface CompletedItemSummary {
  questionId: string;
  scoreAwarded: number;
  maxMarks: number;
  ratingLabel: string;
}

interface StudyEngineClientProps {
  initialMode: StudyMode;
  initialTypeFilter?: "all" | QuestionType;
  initialHighYieldOnly?: boolean;
  initialCounts: StudyModeCounts;
  initialCards: StudyCard[];
  initialDocFilter: StudyDocFilter | null;
  isAdmin?: boolean;
  schemaReady: boolean;
}

const MODE_TABS: Array<{ id: StudyMode; label: string; subtitle: string }> = [
  { id: "daily", label: "Daily Review", subtitle: "Due by FSRS" },
  { id: "sprint", label: "5-Min Sprint", subtitle: "8 quick cards" },
  { id: "leech", label: "Leech Drill", subtitle: "3+ lapses" },
];

const TYPE_FILTERS: Array<{ id: "all" | QuestionType; label: string }> = [
  { id: "all", label: "All" },
  { id: "mcq", label: "MCQ" },
  { id: "fill_gap", label: "Fill Gap" },
  { id: "short_answer", label: "Short Answer" },
];

const RATING_BADGE_CLASS: Record<string, string> = {
  Again: "border-signal/50 bg-signal-muted/50 text-signal",
  Hard: "border-amber-alert/50 bg-amber-alert/15 text-amber-alert",
  Good: "border-emerald-verified/50 bg-emerald-verified/15 text-emerald-verified",
  Easy: "border-emerald-verified/50 bg-emerald-verified/25 text-emerald-verified",
};

function countPromptGaps(prompt: string): number {
  const matches = prompt.match(/_{3,}|\[blank\]/gi);
  return matches && matches.length > 1 ? matches.length : 1;
}

export function StudyEngineClient({
  initialMode,
  initialTypeFilter = "all",
  initialHighYieldOnly = false,
  initialCounts,
  initialCards,
  initialDocFilter,
  isAdmin = false,
  schemaReady,
}: StudyEngineClientProps) {
  const { openFeedback } = useFeedbackModal();
  const [mode, setMode] = useState<StudyMode>(initialMode);
  const [typeFilter, setTypeFilter] = useState<"all" | QuestionType>(
    initialTypeFilter,
  );
  const [highYieldOnly, setHighYieldOnly] = useState<boolean>(
    initialHighYieldOnly,
  );
  const [practiceAhead, setPracticeAhead] = useState(false);
  const [docFilter, setDocFilter] = useState<StudyDocFilter | null>(
    initialDocFilter,
  );
  const [counts, setCounts] = useState<StudyModeCounts>(initialCounts);
  const [cards, setCards] = useState<StudyCard[]>(initialCards);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoadingQueue, setIsLoadingQueue] = useState(false);

  // Per-card input state
  const [selectedMcq, setSelectedMcq] = useState("");
  const [gapAnswers, setGapAnswers] = useState<string[]>([""]);
  const [shortAnswer, setShortAnswer] = useState("");
  const [confidence, setConfidence] = useState<ConfidenceLevel>("confident");

  // Submission & post-answer state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [completed, setCompleted] = useState<CompletedItemSummary[]>([]);

  const currentCard = cards[currentIndex] ?? null;
  const sessionDone = cards.length > 0 && currentIndex >= cards.length;

  function resetCardInputs(nextCard?: StudyCard) {
    setSelectedMcq("");
    const gapCount = nextCard?.type === "fill_gap" ? countPromptGaps(nextCard.prompt) : 1;
    setGapAnswers(Array.from({ length: gapCount }, () => ""));
    setShortAnswer("");
    setConfidence("confident");
    setSubmitError(null);
    setResult(null);
  }

  async function loadModeQueue(
    nextMode: StudyMode,
    nextTypeFilter: "all" | QuestionType = typeFilter,
    includeEarly: boolean = false,
    nextDocId: string | null = docFilter?.id ?? null,
    nextHighYieldOnly: boolean = highYieldOnly,
  ) {
    setIsLoadingQueue(true);
    setSubmitError(null);
    try {
      const effectiveHighYield = nextMode === "leech" ? false : nextHighYieldOnly;
      const params = new URLSearchParams({
        mode: nextMode,
        type: nextMode === "daily" ? nextTypeFilter : "all",
      });
      if (effectiveHighYield) {
        params.set("highYield", "true");
      }
      if (includeEarly) {
        params.set("includeEarly", "true");
      }
      if (nextDocId && nextMode === "daily") {
        params.set("docId", nextDocId);
      }

      const response = await fetch(`/api/study/queue?${params.toString()}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        typeFilter?: "all" | QuestionType;
        highYieldOnly?: boolean;
        counts?: StudyModeCounts;
        cards?: StudyCard[];
        docFilter?: StudyDocFilter | null;
        error?: string;
      };

      if (!response.ok) {
        setSubmitError(payload.error ?? "Failed to load queue.");
      } else {
        const nextCards = payload.cards ?? [];
        setMode(nextMode);
        setTypeFilter(payload.typeFilter ?? nextTypeFilter);
        setHighYieldOnly(payload.highYieldOnly ?? effectiveHighYield);
        setPracticeAhead(includeEarly);
        setDocFilter(nextMode === "daily" ? (payload.docFilter ?? null) : null);
        if (payload.counts) {
          setCounts(payload.counts);
        }
        setCards(nextCards);
        setCurrentIndex(0);
        setCompleted([]);
        resetCardInputs(nextCards[0]);
      }
    } catch {
      setSubmitError("Network error while loading study queue.");
    } finally {
      setIsLoadingQueue(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentCard || isSubmitting) {
      return;
    }

    let answerPayload = "";
    if (currentCard.type === "mcq") {
      answerPayload = selectedMcq.trim();
    } else if (currentCard.type === "fill_gap") {
      answerPayload = gapAnswers.map((a) => a.trim()).join(" | ").trim();
    } else {
      answerPayload = shortAnswer.trim();
    }

    if (!answerPayload) {
      setSubmitError("Enter or select an answer before submitting.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch("/api/study/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: currentCard.id,
          mode,
          userAnswer: answerPayload,
          confidence,
        }),
      });

      const payload = (await response.json()) as SubmitResult & {
        error?: string;
      };

      if (!response.ok) {
        setSubmitError(payload.error ?? "Submission failed.");
      } else {
        setResult(payload);
        setCompleted((prev) => [
          ...prev,
          {
            questionId: currentCard.id,
            scoreAwarded: payload.scoreAwarded,
            maxMarks: payload.maxMarks,
            ratingLabel: payload.fsrs.ratingLabel,
          },
        ]);
      }
    } catch {
      setSubmitError("Network error while grading your response.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleNextCard() {
    const nextIdx = currentIndex + 1;
    setCurrentIndex(nextIdx);
    resetCardInputs(cards[nextIdx]);
  }

  const modeCountForTab = (tabId: StudyMode): number => {
    if (tabId === "daily") return counts.dailyDue;
    if (tabId === "sprint") return counts.sprintDue;
    return counts.leechCount;
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-ink-muted">
            Verified Deck • ts-fsrs
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
            Study Engine
          </h1>
        </div>
        <div className="font-mono text-xs text-ink-muted">
          Verified Pool:{" "}
          <span className="font-semibold text-emerald-verified">
            {counts.totalVerified}
          </span>
        </div>
      </header>

      {!schemaReady && (
        <div className="rounded-xl border border-amber-alert/40 bg-amber-alert/10 p-4 text-xs text-ink-primary">
          Apply the Supabase SQL migrations and verify at least one question on
          desktop before studying.
        </div>
      )}

      {docFilter && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-signal/40 bg-signal-muted/25 px-4 py-3 text-xs">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-signal">
              Targeted Document Drill:
            </span>{" "}
            <span className="font-semibold text-ink-primary">
              [{docFilter.category}] {docFilter.title}
            </span>
          </div>
          <button
            type="button"
            disabled={isLoadingQueue}
            onClick={() =>
              void loadModeQueue("daily", typeFilter, practiceAhead, null)
            }
            className="rounded-lg border border-surface-700 bg-surface-900 px-3 py-1 font-medium text-ink-secondary hover:text-ink-primary"
          >
            Clear Filter
          </button>
        </div>
      )}

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-2">
        {MODE_TABS.map((tab) => {
          const active = mode === tab.id;
          const badgeCount = modeCountForTab(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              disabled={isLoadingQueue}
              onClick={() => void loadModeQueue(tab.id, "all", false)}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                active
                  ? "border-signal bg-signal-muted/35 text-ink-primary"
                  : "border-surface-700 bg-surface-900 text-ink-secondary hover:bg-surface-850 hover:text-ink-primary"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="text-xs font-semibold sm:text-sm">
                  {tab.label}
                </span>
                <span className="rounded bg-surface-850 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-ink-primary">
                  {badgeCount}
                </span>
              </div>
              <span className="mt-0.5 hidden text-[11px] text-ink-muted sm:block">
                {tab.subtitle}
              </span>
            </button>
          );
        })}
      </div>

      {/* Type filter pills & High Yield toggle */}
      {(mode === "daily" || mode === "sprint") && (
        <div className="flex flex-wrap items-center gap-2">
          {mode === "daily" &&
            TYPE_FILTERS.map((filter) => {
              const active = typeFilter === filter.id;
              const filterCount = counts.typeCounts[filter.id];
              return (
                <button
                  key={filter.id}
                  type="button"
                  disabled={isLoadingQueue}
                  onClick={() =>
                    void loadModeQueue(
                      "daily",
                      filter.id,
                      practiceAhead,
                      docFilter?.id ?? null,
                      highYieldOnly,
                    )
                  }
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "border-signal/60 bg-signal-muted/40 text-ink-primary"
                      : "border-surface-700 bg-surface-900 text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {filter.label}{" "}
                  <span className="font-mono tabular-nums text-ink-muted">
                    ({filterCount})
                  </span>
                </button>
              );
            })}

          <button
            type="button"
            disabled={isLoadingQueue}
            aria-pressed={highYieldOnly}
            onClick={() =>
              void loadModeQueue(
                mode,
                mode === "daily" ? typeFilter : "all",
                practiceAhead,
                docFilter?.id ?? null,
                !highYieldOnly,
              )
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              highYieldOnly
                ? "border-rose-500/60 bg-rose-500/15 text-rose-200"
                : "border-surface-700 bg-surface-900 text-ink-secondary hover:border-amber-alert/40 hover:text-ink-primary"
            }`}
          >
            <Flame
              className={`h-3.5 w-3.5 shrink-0 ${
                highYieldOnly ? "text-rose-400" : "text-amber-alert"
              }`}
            />
            <span>High Yield (67%+)</span>
            <span
              className={`font-mono tabular-nums ${
                highYieldOnly ? "text-rose-300" : "text-ink-muted"
              }`}
            >
              ({counts.highYieldCount})
            </span>
          </button>
        </div>
      )}

      {isLoadingQueue ? (
        <div className="flex items-center justify-center rounded-xl border border-surface-700 bg-surface-900 p-12 text-xs text-ink-secondary">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-signal" />
          <span>Loading study queue...</span>
        </div>
      ) : sessionDone ? (
        <section className="rounded-xl border border-surface-700 bg-surface-900 p-8 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-verified" />
          <h2 className="mt-4 text-lg font-semibold text-ink-primary">
            Session Complete
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Reviewed {completed.length}{" "}
            {completed.length === 1 ? "card" : "cards"} • Total score{" "}
            <span className="font-mono font-semibold text-ink-primary">
              {completed.reduce((s, c) => s + c.scoreAwarded, 0)} /{" "}
              {completed.reduce((s, c) => s + c.maxMarks, 0)}
            </span>
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadModeQueue(mode, typeFilter, false)}
              className="inline-flex items-center gap-2 rounded-lg bg-signal px-4 py-2.5 text-xs font-semibold text-white hover:bg-signal-hover"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Check Due Queue</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-lg border border-surface-700 bg-surface-850 px-4 py-2.5 text-xs font-medium text-ink-primary hover:bg-surface-800"
            >
              <span>Dashboard</span>
            </Link>
          </div>
        </section>
      ) : !currentCard ? (
        (() => {
          const selectedTypeLabel =
            TYPE_FILTERS.find((f) => f.id === typeFilter)?.label ?? "";
          const selectedTypeTotal =
            mode === "daily"
              ? counts.typeCounts[typeFilter]
              : highYieldOnly
                ? counts.highYieldCount
                : counts.totalVerified;
          const noHighYieldQuestions =
            mode !== "leech" && highYieldOnly && counts.highYieldCount === 0;
          const noCardsForSelectedType =
            mode === "daily" && typeFilter !== "all" && selectedTypeTotal === 0;

          return (
            <section className="rounded-xl border border-surface-700 bg-surface-900 p-8 text-center">
              <BookOpen className="mx-auto h-9 w-9 text-ink-muted" />
              <h2 className="mt-4 text-base font-semibold text-ink-primary">
                {mode === "leech"
                  ? "No leech cards (3+ lapses)"
                  : counts.totalVerified === 0
                    ? "No verified questions in your bank yet"
                    : noHighYieldQuestions
                      ? "No High Yield (67%+) questions tagged yet"
                      : noCardsForSelectedType
                        ? `No verified ${selectedTypeLabel} questions match this filter`
                        : highYieldOnly
                          ? "No due High Yield (67%+) cards right now"
                          : typeFilter !== "all" && mode === "daily"
                            ? `No due ${selectedTypeLabel} cards right now`
                            : "No due cards right now"}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-ink-secondary">
                {counts.totalVerified === 0
                  ? isAdmin
                    ? "Verify questions in Question Triage to start spaced repetition."
                    : "Ask your admin to verify questions before studying."
                  : mode === "leech"
                    ? "Great work — questions only enter Leech Drill once lapse count reaches 3."
                    : noHighYieldQuestions
                      ? "Run the Smyrk probability tagger or toggle off High Yield (67%+) to study all verified questions."
                      : noCardsForSelectedType
                        ? `There are currently 0 verified ${selectedTypeLabel} questions for the current filter.`
                        : "Your FSRS queue is caught up. You can study ahead from your verified bank if you want extra practice."}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {noHighYieldQuestions && (
                  <button
                    type="button"
                    onClick={() =>
                      void loadModeQueue(
                        mode,
                        typeFilter,
                        false,
                        docFilter?.id ?? null,
                        false,
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-signal px-4 py-2.5 text-xs font-semibold text-white hover:bg-signal-hover"
                  >
                    <span>Show All Questions</span>
                  </button>
                )}
                {noCardsForSelectedType && !noHighYieldQuestions && (
                  <button
                    type="button"
                    onClick={() =>
                      void loadModeQueue(
                        "daily",
                        "all",
                        false,
                        docFilter?.id ?? null,
                        highYieldOnly,
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-signal px-4 py-2.5 text-xs font-semibold text-white hover:bg-signal-hover"
                  >
                    <span>Show All Types</span>
                  </button>
                )}
                {selectedTypeTotal > 0 && mode !== "leech" && (
                  <button
                    type="button"
                    onClick={() =>
                      void loadModeQueue(
                        mode,
                        typeFilter,
                        true,
                        docFilter?.id ?? null,
                        highYieldOnly,
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-signal px-4 py-2.5 text-xs font-semibold text-white hover:bg-signal-hover"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>Practice Ahead Anyway</span>
                  </button>
                )}
                {isAdmin && (
                  <Link
                    href="/triage"
                    className="inline-flex items-center gap-2 rounded-lg border border-surface-700 bg-surface-850 px-4 py-2.5 text-xs font-medium text-ink-primary hover:bg-surface-800"
                  >
                    <span>Open Question Triage</span>
                  </Link>
                )}
              </div>
            </section>
          );
        })()
      ) : !result ? (
        /* PRE-ANSWER QUESTION CARD */
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-surface-700 bg-surface-900 p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-700 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-surface-700 bg-surface-850 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-ink-primary">
                {currentCard.type === "mcq"
                  ? "MCQ"
                  : currentCard.type === "fill_gap"
                    ? "Fill-in-the-Gap"
                    : "Short Answer"}
              </span>
              <QuestionOriginBadge origin={currentCard.origin} />
              <ExamProbabilityBadge
                examProbability={currentCard.exam_probability}
                isTrending={currentCard.is_trending}
                probabilityTopic={currentCard.probability_topic}
              />
              <span className="font-mono text-xs text-ink-muted">
                {currentCard.max_marks}{" "}
                {currentCard.max_marks === 1 ? "mark" : "marks"}
              </span>
              {currentCard.lapse_count >= 3 && (
                <span className="inline-flex items-center gap-1 rounded border border-amber-alert/40 bg-amber-alert/10 px-2 py-0.5 font-mono text-[11px] text-amber-alert">
                  <Flame className="h-3 w-3" />
                  <span>Leech ({currentCard.lapse_count} lapses)</span>
                </span>
              )}
            </div>
            <span className="font-mono text-xs tabular-nums text-ink-muted">
              Card {currentIndex + 1} / {cards.length}
            </span>
          </div>

          <h2 className="mt-5 whitespace-pre-wrap text-base font-medium leading-relaxed text-ink-primary sm:text-lg">
            {currentCard.prompt}
          </h2>

          {/* MCQ Interactive Selection */}
          {currentCard.type === "mcq" && currentCard.options && (
            <div className="mt-5 space-y-2.5">
              {currentCard.options.map((option, idx) => {
                const selected = selectedMcq === option;
                return (
                  <button
                    key={`${idx}-${option}`}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setSelectedMcq(option)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left text-sm transition-colors ${
                      selected
                        ? "border-signal bg-signal-muted/35 text-ink-primary"
                        : "border-surface-700 bg-surface-950 text-ink-secondary hover:border-ink-muted hover:text-ink-primary"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] font-semibold ${
                        selected
                          ? "border-signal bg-signal text-white"
                          : "border-surface-700 bg-surface-850 text-ink-muted"
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="leading-relaxed">{option}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Fill-in-the-Gap Inputs */}
          {currentCard.type === "fill_gap" && (
            <div className="mt-5 space-y-3">
              {gapAnswers.map((val, idx) => (
                <div key={idx}>
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                    {gapAnswers.length > 1 ? `Blank ${idx + 1}` : "Your Answer"}
                  </label>
                  <input
                    type="text"
                    value={val}
                    disabled={isSubmitting}
                    onChange={(e) => {
                      const next = [...gapAnswers];
                      next[idx] = e.target.value;
                      setGapAnswers(next);
                    }}
                    placeholder="Type exact term, value, or standard FRV abbreviation..."
                    className="w-full rounded-lg border border-surface-700 bg-surface-950 px-4 py-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Short Answer + Voice-to-Text */}
          {currentCard.type === "short_answer" && (
            <div className="mt-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="short-answer-input"
                  className="font-mono text-[11px] uppercase tracking-wider text-ink-muted"
                >
                  Written Response (Assessed on operational intent & safety)
                </label>
                <VoiceDictationButton
                  disabled={isSubmitting}
                  onTranscript={(spoken) =>
                    setShortAnswer((prev) =>
                      prev.trim() ? `${prev.trim()} ${spoken}` : spoken,
                    )
                  }
                />
              </div>
              <textarea
                id="short-answer-input"
                rows={6}
                value={shortAnswer}
                disabled={isSubmitting}
                onChange={(e) => setShortAnswer(e.target.value)}
                placeholder="Outline your actions, safety considerations, PPE/BA, notifications, and command priorities..."
                className="w-full rounded-xl border border-surface-700 bg-surface-950 p-4 text-sm leading-relaxed text-ink-primary placeholder:text-ink-muted focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal"
              />
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-signal/50 bg-signal-muted/40 p-3 text-xs text-ink-primary"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Confidence Toggle + Submit Bar */}
          <div className="mt-6 flex flex-col gap-4 border-t border-surface-700 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                <span className="text-xs font-medium text-ink-muted">
                  Confidence:
                </span>
                <div
                  role="group"
                  aria-label="Answer confidence"
                  className="grid grid-cols-3 rounded-lg border border-surface-700 bg-surface-950 p-0.5 sm:inline-flex"
                >
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setConfidence("confident")}
                    className={`rounded-md px-2.5 py-1.5 text-center text-xs font-medium transition-colors sm:px-3 ${
                      confidence === "confident"
                        ? "bg-surface-800 text-ink-primary"
                        : "text-ink-muted hover:text-ink-secondary"
                    }`}
                  >
                    Confident
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setConfidence("guessed")}
                    title="Guessed — correct answers are scheduled as Hard"
                    className={`rounded-md px-2.5 py-1.5 text-center text-xs font-medium transition-colors sm:px-3 ${
                      confidence === "guessed"
                        ? "bg-amber-alert/20 text-amber-alert"
                        : "text-ink-muted hover:text-ink-secondary"
                    }`}
                  >
                    Guessed
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setConfidence("researched")}
                    title="Looked up in doctrine — returns soon for unaided recall"
                    className={`rounded-md px-2.5 py-1.5 text-center text-xs font-medium transition-colors sm:px-3 ${
                      confidence === "researched"
                        ? "bg-sky-500/20 text-sky-300"
                        : "text-ink-muted hover:text-ink-secondary"
                    }`}
                  >
                    Researched
                  </button>
                </div>
              </div>
              <p
                className={`text-[11px] ${
                  confidence === "researched"
                    ? "text-sky-300/90"
                    : confidence === "guessed"
                      ? "text-amber-alert/85"
                      : "text-ink-muted"
                }`}
              >
                {confidence === "researched"
                  ? "Looked up in doctrine — scheduled for unaided recall check (no lapse penalty if correct)."
                  : confidence === "guessed"
                    ? "Correct guesses are scheduled as Hard so they return sooner."
                    : "Unaided recall — select Researched if you looked it up in doctrine."}
              </p>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-signal px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-hover disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {currentCard.type === "short_answer"
                      ? "FRV Assessor Grading..."
                      : "Checking..."}
                  </span>
                </>
              ) : (
                <>
                  {currentCard.type === "short_answer" && (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>Submit Answer</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() =>
                openFeedback({
                  type: "question_issue",
                  questionId: currentCard.id,
                  questionPrompt: currentCard.prompt,
                })
              }
              className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted transition-colors hover:text-ink-secondary"
            >
              <Flag className="h-3 w-3" />
              <span>Report issue with this question</span>
            </button>
          </div>
        </form>
      ) : (
        /* POST-ANSWER LAYOUT: Desktop split-screen (left breakdown, right doctrine) | Mobile single-column + drawer */
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <section className="rounded-xl border border-surface-700 bg-surface-900 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-700 pb-4">
                <div className="flex items-center gap-2.5">
                  {result.isCorrect ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-verified" />
                  ) : (
                    <XCircle className="h-6 w-6 text-signal" />
                  )}
                  <div>
                    <p className="font-mono text-lg font-semibold tabular-nums text-ink-primary">
                      {result.scoreAwarded} / {result.maxMarks} marks (
                      {result.percentage}%)
                    </p>
                    <p className="text-xs text-ink-muted">
                      Next review in {result.fsrs.intervalLabel}
                    </p>
                  </div>
                </div>

                <span
                  className={`rounded-lg border px-3 py-1 font-mono text-xs font-semibold ${
                    RATING_BADGE_CLASS[result.fsrs.ratingLabel] ??
                    "border-surface-700 bg-surface-850 text-ink-primary"
                  }`}
                >
                  FSRS: {result.fsrs.ratingLabel}
                </span>
              </div>

              {result.confidence === "researched" && (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 font-mono text-[11px] font-medium text-sky-300">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                  <span>Researched • Scheduled for recall check</span>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="rounded border border-surface-700 bg-surface-850 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-ink-primary">
                  {currentCard.type === "mcq"
                    ? "MCQ"
                    : currentCard.type === "fill_gap"
                      ? "Fill-in-the-Gap"
                      : "Short Answer"}
                </span>
                <QuestionOriginBadge origin={currentCard.origin} />
                <ExamProbabilityBadge
                  examProbability={currentCard.exam_probability}
                  isTrending={currentCard.is_trending}
                  probabilityTopic={currentCard.probability_topic}
                />
              </div>

              <p className="mt-2.5 text-xs font-medium text-ink-muted">
                {currentCard.prompt}
              </p>

              <div className="mt-4 rounded-lg border border-surface-700 bg-surface-950 p-4">
                <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  Assessor Feedback
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-primary">
                  {result.feedback}
                </p>
              </div>

              {result.memoryHook && (
                <div className="mt-4 rounded-lg border border-amber-alert/40 bg-amber-alert/10 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-alert">
                    <Lightbulb className="h-4 w-4" />
                    <span>Leech Memory Hook</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-primary">
                    {result.memoryHook}
                  </p>
                </div>
              )}

              {(result.pointsHit.length > 0 ||
                result.pointsMissed.length > 0) && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-surface-700 bg-surface-950 p-3.5">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-verified">
                      Points Hit ({result.pointsHit.length})
                    </p>
                    {result.pointsHit.length === 0 ? (
                      <p className="mt-2 text-xs text-ink-muted">None</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5 text-xs text-ink-secondary">
                        {result.pointsHit.map((pt, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-verified" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-lg border border-surface-700 bg-surface-950 p-3.5">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-signal">
                      Points Missed ({result.pointsMissed.length})
                    </p>
                    {result.pointsMissed.length === 0 ? (
                      <p className="mt-2 text-xs text-ink-muted">None</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5 text-xs text-ink-secondary">
                        {result.pointsMissed.map((pt, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-signal" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {result.blindSpotTags.length > 0 && (
                <div className="mt-4">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                    Blind-Spot Tags
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {result.blindSpotTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-amber-alert/40 bg-amber-alert/10 px-2.5 py-1 font-mono text-[11px] text-amber-alert"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-4 rounded-lg border border-surface-700 bg-surface-950 p-4">
                <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  Official Model Answer
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">
                  {result.modelAnswer}
                </p>
                {result.sourceReference && (
                  <p className="mt-2 font-mono text-[11px] text-ink-muted">
                    Ref: {result.sourceReference}
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    openFeedback({
                      type: "question_issue",
                      questionId: currentCard.id,
                      questionPrompt: currentCard.prompt,
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted transition-colors hover:text-ink-secondary"
                >
                  <Flag className="h-3 w-3" />
                  <span>Report issue with this question</span>
                </button>

                <button
                  type="button"
                  onClick={handleNextCard}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-signal px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-hover sm:w-auto"
                >
                  <span>
                    {currentIndex + 1 >= cards.length
                      ? "Finish Session"
                      : "Next Question"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </section>

            {/* Mobile Collapsible Drawer */}
            <MobileDoctrineDrawer
              chunks={result.doctrineChunks}
              highlightSources={[
                result.modelAnswer,
                ...result.pointsHit,
                ...result.pointsMissed,
              ]}
            />
          </div>

          {/* Desktop Split-Screen Right Pane */}
          <aside className="hidden lg:col-span-5 lg:block">
            <div className="sticky top-6 rounded-xl border border-surface-700 bg-surface-900 p-5">
              <div className="mb-4 flex items-center justify-between border-b border-surface-700 pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-verified">
                  <BookOpen className="h-4 w-4" />
                  <span>Cited Official Doctrine</span>
                </div>
                <span className="font-mono text-[11px] text-ink-muted">
                  {result.doctrineChunks.length} excerpts
                </span>
              </div>

              <div className="max-h-[70vh] overflow-y-auto pr-1">
                <DoctrineReferenceList
                  chunks={result.doctrineChunks}
                  highlightSources={[
                    result.modelAnswer,
                    ...result.pointsHit,
                    ...result.pointsMissed,
                  ]}
                />
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
