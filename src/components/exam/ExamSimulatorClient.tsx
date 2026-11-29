"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Coffee,
  Eye,
  FileBarChart,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { ExamQuestionItem } from "@/app/api/exam/generate/route";
import type {
  DocumentScoreBreakdown,
  GradedExamQuestionResult,
} from "@/app/api/exam/grade/route";
import { countPromptGaps } from "@/lib/study/objective-grading";

type ExamPhase =
  | "setup"
  | "reading"
  | "block1"
  | "break"
  | "block2"
  | "grading"
  | "results";

interface ExamGradeReport {
  passed: boolean;
  passThreshold: number;
  overallPercentage: number;
  scoreAwarded: number;
  maxMarks: number;
  block1: {
    questionCount: number;
    scoreAwarded: number;
    maxMarks: number;
    percentage: number;
  };
  block2: {
    questionCount: number;
    scoreAwarded: number;
    maxMarks: number;
    percentage: number;
  };
  documentBreakdown: DocumentScoreBreakdown[];
  results: GradedExamQuestionResult[];
}

interface ExamSimulatorClientProps {
  bankCounts: {
    total: number;
    mcq: number;
    fillGap: number;
    shortAnswer: number;
  };
  schemaReady: boolean;
}

const READING_SECONDS = 10 * 60;
const BLOCK_SECONDS = 60 * 60;
const BREAK_SECONDS = 15 * 60;

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ExamSimulatorClient({
  bankCounts,
  schemaReady,
}: ExamSimulatorClientProps) {
  const [phase, setPhase] = useState<ExamPhase>("setup");
  const [requestedLength, setRequestedLength] = useState<number>(30);
  const [secondsLeft, setSecondsLeft] = useState<number>(READING_SECONDS);

  const [block1, setBlock1] = useState<ExamQuestionItem[]>([]);
  const [block2, setBlock2] = useState<ExamQuestionItem[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [gapAnswers, setGapAnswers] = useState<Record<string, string[]>>({});

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ExamGradeReport | null>(null);

  const submittingRef = useRef(false);

  const submitFinalExam = useCallback(
    async (b1: ExamQuestionItem[], b2: ExamQuestionItem[]) => {
      if (submittingRef.current) {
        return;
      }
      submittingRef.current = true;
      setPhase("grading");
      setError(null);

      const allItems = [...b1, ...b2];
      const payloadAnswers = allItems.map((q) => {
        let userAnswer = answers[q.id] ?? "";
        if (q.type === "fill_gap") {
          const parts = gapAnswers[q.id];
          if (parts && parts.length > 0) {
            userAnswer = parts.map((p) => p.trim()).join(" | ").trim();
          }
        }
        return {
          questionId: q.id,
          block: q.block,
          userAnswer,
        };
      });

      try {
        const response = await fetch("/api/exam/grade", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers: payloadAnswers }),
        });

        const data = (await response.json()) as ExamGradeReport & {
          error?: string;
        };

        if (!response.ok) {
          setError(data.error ?? "Exam grading failed.");
          setPhase("block2");
        } else {
          setReport(data);
          setPhase("results");
        }
      } catch {
        setError("Network error while batch-grading exam.");
        setPhase("block2");
      } finally {
        submittingRef.current = false;
      }
    },
    [answers, gapAnswers],
  );

  // Countdown timer across Reading (10m), Block 1 (60m), Break (15m), Block 2 (60m)
  useEffect(() => {
    if (
      phase !== "reading" &&
      phase !== "block1" &&
      phase !== "break" &&
      phase !== "block2"
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (phase === "reading") {
            setPhase("block1");
            setActiveIndex(0);
            return BLOCK_SECONDS;
          }
          if (phase === "block1") {
            setPhase("break");
            return BREAK_SECONDS;
          }
          if (phase === "break") {
            setPhase("block2");
            setActiveIndex(0);
            return BLOCK_SECONDS;
          }
          if (phase === "block2") {
            void submitFinalExam(block1, block2);
            return 0;
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase, block1, block2, submitFinalExam]);

  async function startExam() {
    setIsGenerating(true);
    setError(null);
    setReport(null);
    setAnswers({});
    setGapAnswers({});

    try {
      const response = await fetch("/api/exam/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ totalQuestions: requestedLength }),
      });

      const payload = (await response.json()) as {
        block1?: ExamQuestionItem[];
        block2?: ExamQuestionItem[];
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error ?? "Failed to generate exam paper.");
        return;
      }

      setBlock1(payload.block1 ?? []);
      setBlock2(payload.block2 ?? []);
      setActiveIndex(0);
      setSecondsLeft(READING_SECONDS);
      setPhase("reading");
    } catch {
      setError("Network error while generating exam paper.");
    } finally {
      setIsGenerating(false);
    }
  }

  const activeBlockQuestions = useMemo(() => {
    if (phase === "reading" || phase === "block1") {
      return block1;
    }
    if (phase === "block2") {
      return block2;
    }
    return [];
  }, [phase, block1, block2]);

  const currentQuestion = activeBlockQuestions[activeIndex] ?? null;
  const isLocked = phase === "reading";

  function isQuestionAnswered(q: ExamQuestionItem): boolean {
    if (q.type === "fill_gap") {
      const parts = gapAnswers[q.id] ?? [];
      return parts.some((p) => p.trim().length > 0);
    }
    return Boolean((answers[q.id] ?? "").trim());
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-ink-muted">
            FRV Station Officer Stage 1
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
            Stage 1 Exam Simulator
          </h1>
        </div>
        {phase !== "setup" && phase !== "results" && phase !== "grading" && (
          <div
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 font-mono text-sm font-semibold tabular-nums ${
              isLocked
                ? "border-amber-alert/50 bg-amber-alert/15 text-amber-alert"
                : secondsLeft <= 300
                  ? "border-signal bg-signal-muted/50 text-signal"
                  : "border-surface-700 bg-surface-900 text-ink-primary"
            }`}
          >
            <Clock className="h-4 w-4" />
            <span>{formatClock(secondsLeft)}</span>
          </div>
        )}
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-signal/50 bg-signal-muted/40 p-4 text-xs text-ink-primary"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
          <span>{error}</span>
        </div>
      )}

      {/* SETUP PHASE */}
      {phase === "setup" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="rounded-xl border border-surface-700 bg-surface-900 p-6 lg:col-span-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-secondary">
              Assessment Structure
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-surface-700 bg-surface-950 p-4">
                <p className="font-mono text-xs text-amber-alert">
                  Phase 1 • 10 Minutes
                </p>
                <p className="mt-1 text-sm font-semibold text-ink-primary">
                  Reading-Only Window
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Review Block 1 prompts while all answer inputs remain locked.
                </p>
              </div>
              <div className="rounded-lg border border-surface-700 bg-surface-950 p-4">
                <p className="font-mono text-xs text-signal">
                  Phase 2 & 4 • 2 × 60 Minutes
                </p>
                <p className="mt-1 text-sm font-semibold text-ink-primary">
                  Two Timed Blocks + 15m Break
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Balanced MCQ, Fill-Gap & Short Answer blocks with optional
                  15-minute break screen between them.
                </p>
              </div>
            </div>

            <div className="mt-5">
              <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-ink-muted">
                Paper Length (Verified Bank: {bankCounts.total} available)
              </label>
              <div className="flex flex-wrap gap-2">
                {[20, 30, 40].map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setRequestedLength(size)}
                    className={`rounded-lg border px-4 py-2 font-mono text-xs font-semibold transition-colors ${
                      requestedLength === size
                        ? "border-signal bg-signal-muted/40 text-ink-primary"
                        : "border-surface-700 bg-surface-950 text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    {size} Questions
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-surface-700 pt-5">
              <p className="text-xs text-ink-secondary">
                Pass benchmark:{" "}
                <span className="font-mono font-semibold text-emerald-verified">
                  70% minimum
                </span>{" "}
                • Batch-graded via{" "}
                <code className="font-mono text-ink-primary">
                  gemini-3.5-flash-lite
                </code>
              </p>

              <button
                type="button"
                disabled={isGenerating || !schemaReady || bankCounts.total === 0}
                onClick={() => void startExam()}
                className="inline-flex items-center gap-2 rounded-lg bg-signal px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Building Paper...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    <span>Start Exam Simulation</span>
                  </>
                )}
              </button>
            </div>
          </section>

          <aside className="rounded-xl border border-surface-700 bg-surface-900 p-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              Verified Question Pool
            </h2>
            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-surface-800 pb-2">
                <dt className="text-ink-secondary">MCQ</dt>
                <dd className="font-mono font-semibold text-ink-primary">
                  {bankCounts.mcq}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-surface-800 pb-2">
                <dt className="text-ink-secondary">Fill-in-the-Gap</dt>
                <dd className="font-mono font-semibold text-ink-primary">
                  {bankCounts.fillGap}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-surface-800 pb-2">
                <dt className="text-ink-secondary">Short Answer</dt>
                <dd className="font-mono font-semibold text-ink-primary">
                  {bankCounts.shortAnswer}
                </dd>
              </div>
              <div className="flex items-center justify-between pt-1">
                <dt className="font-semibold text-ink-primary">
                  Total Verified
                </dt>
                <dd className="font-mono font-semibold text-emerald-verified">
                  {bankCounts.total}
                </dd>
              </div>
            </dl>
            {bankCounts.total === 0 && (
              <Link
                href="/ingestion"
                className="mt-5 inline-flex w-full items-center justify-center rounded-lg border border-surface-700 bg-surface-850 px-4 py-2 text-xs font-medium text-ink-primary hover:bg-surface-800"
              >
                Verify Questions First
              </Link>
            )}
          </aside>
        </div>
      )}

      {/* BREAK SCREEN (15:00 OPTIONAL) */}
      {phase === "break" && (
        <section className="rounded-xl border border-surface-700 bg-surface-900 p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-surface-700 bg-surface-850 text-amber-alert">
            <Coffee className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-ink-primary">
            Block 1 Complete — Optional 15-Minute Break
          </h2>
          <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-amber-alert">
            {formatClock(secondsLeft)}
          </p>
          <p className="mx-auto mt-2 max-w-md text-xs text-ink-secondary">
            Step away or reset before Block 2 begins. Block 2 will start
            automatically when the timer reaches 00:00, or start immediately
            below.
          </p>
          <button
            type="button"
            onClick={() => {
              setPhase("block2");
              setActiveIndex(0);
              setSecondsLeft(BLOCK_SECONDS);
            }}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-signal px-5 py-2.5 text-sm font-semibold text-white hover:bg-signal-hover"
          >
            <Play className="h-4 w-4" />
            <span>Start Block 2 Now</span>
          </button>
        </section>
      )}

      {/* GRADING SPINNER */}
      {phase === "grading" && (
        <section className="rounded-xl border border-surface-700 bg-surface-900 p-12 text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-signal" />
          <h2 className="mt-4 text-base font-semibold text-ink-primary">
            Batch-Grading Stage 1 Exam Paper...
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Scoring objective responses and evaluating all short answers via{" "}
            <code className="font-mono text-ink-primary">gemini-3.5-flash-lite</code>.
          </p>
        </section>
      )}

      {/* ACTIVE EXAM BLOCK (READING / BLOCK 1 / BLOCK 2) */}
      {(phase === "reading" || phase === "block1" || phase === "block2") &&
        currentQuestion && (
          <div className="space-y-4">
            {/* Phase Status Banner */}
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                isLocked
                  ? "border-amber-alert/40 bg-amber-alert/10 text-ink-primary"
                  : "border-surface-700 bg-surface-900 text-ink-secondary"
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {isLocked ? (
                  <>
                    <Lock className="h-4 w-4 text-amber-alert" />
                    <span className="text-amber-alert">
                      READING TIME — INPUTS LOCKED (Block 1 Preview)
                    </span>
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="h-4 w-4 text-emerald-verified" />
                    <span className="text-ink-primary">
                      {phase === "block1"
                        ? "Block 1 Active (60 min)"
                        : "Block 2 Active (60 min)"}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                {phase === "reading" && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhase("block1");
                      setActiveIndex(0);
                      setSecondsLeft(BLOCK_SECONDS);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-alert/40 bg-surface-950 px-3 py-1.5 font-medium text-amber-alert hover:bg-surface-850"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Begin Writing Early</span>
                  </button>
                )}
                {phase === "block1" && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhase("break");
                      setSecondsLeft(BREAK_SECONDS);
                    }}
                    className="rounded-lg bg-signal px-3.5 py-1.5 font-semibold text-white hover:bg-signal-hover"
                  >
                    Finish Block 1
                  </button>
                )}
                {phase === "block2" && (
                  <button
                    type="button"
                    onClick={() => void submitFinalExam(block1, block2)}
                    className="rounded-lg bg-emerald-verified px-3.5 py-1.5 font-semibold text-surface-950 hover:opacity-90"
                  >
                    Submit Final Exam
                  </button>
                )}
              </div>
            </div>

            {/* Question Palette */}
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-surface-700 bg-surface-900 p-3">
              {activeBlockQuestions.map((q, idx) => {
                const active = idx === activeIndex;
                const answered = isQuestionAnswered(q);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`h-8 w-9 rounded-md border font-mono text-xs font-semibold transition-colors ${
                      active
                        ? "border-signal bg-signal text-white"
                        : answered
                          ? "border-emerald-verified/50 bg-emerald-verified/15 text-emerald-verified"
                          : "border-surface-700 bg-surface-950 text-ink-muted hover:text-ink-primary"
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Question Card */}
            <section className="rounded-xl border border-surface-700 bg-surface-900 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-700 pb-3">
                <div className="flex items-center gap-2">
                  <span className="rounded border border-surface-700 bg-surface-850 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-ink-primary">
                    {currentQuestion.type}
                  </span>
                  <span className="font-mono text-xs text-ink-muted">
                    {currentQuestion.max_marks}{" "}
                    {currentQuestion.max_marks === 1 ? "mark" : "marks"}
                  </span>
                </div>
                <span className="font-mono text-xs text-ink-muted">
                  Question {activeIndex + 1} / {activeBlockQuestions.length}
                </span>
              </div>

              <h2 className="mt-4 whitespace-pre-wrap text-base font-medium leading-relaxed text-ink-primary">
                {currentQuestion.prompt}
              </h2>

              {currentQuestion.type === "mcq" && currentQuestion.options && (
                <div className="mt-5 space-y-2.5">
                  {currentQuestion.options.map((opt, idx) => {
                    const selected = answers[currentQuestion.id] === opt;
                    return (
                      <button
                        key={`${idx}-${opt}`}
                        type="button"
                        disabled={isLocked}
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: opt,
                          }))
                        }
                        className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition-colors ${
                          selected
                            ? "border-signal bg-signal-muted/35 text-ink-primary"
                            : "border-surface-700 bg-surface-950 text-ink-secondary hover:text-ink-primary"
                        } disabled:cursor-not-allowed disabled:opacity-60`}
                      >
                        <span className="mt-0.5 font-mono text-xs font-semibold text-ink-muted">
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {currentQuestion.type === "fill_gap" && (
                <div className="mt-5 space-y-3">
                  {Array.from({
                    length: countPromptGaps(currentQuestion.prompt),
                  }).map((_, idx) => {
                    const currentGaps = gapAnswers[currentQuestion.id] ?? [];
                    return (
                      <input
                        key={idx}
                        type="text"
                        disabled={isLocked}
                        value={currentGaps[idx] ?? ""}
                        onChange={(e) => {
                          const total = countPromptGaps(currentQuestion.prompt);
                          const next = Array.from(
                            { length: total },
                            (__, i) => currentGaps[i] ?? "",
                          );
                          next[idx] = e.target.value;
                          setGapAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: next,
                          }));
                        }}
                        placeholder={
                          isLocked
                            ? "Locked during reading time..."
                            : "Enter exact term or value..."
                        }
                        className="w-full rounded-lg border border-surface-700 bg-surface-950 px-4 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    );
                  })}
                </div>
              )}

              {currentQuestion.type === "short_answer" && (
                <div className="mt-5">
                  <textarea
                    rows={6}
                    disabled={isLocked}
                    value={answers[currentQuestion.id] ?? ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [currentQuestion.id]: e.target.value,
                      }))
                    }
                    placeholder={
                      isLocked
                        ? "Inputs are locked during the 10-minute reading-only window."
                        : "Write your Station Officer response (actions, safety controls, notifications, command priorities)..."
                    }
                    className="w-full rounded-xl border border-surface-700 bg-surface-950 p-4 text-sm leading-relaxed text-ink-primary placeholder:text-ink-muted disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </div>
              )}

              <div className="mt-5 flex items-center justify-between border-t border-surface-700 pt-4">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  className="rounded-lg border border-surface-700 bg-surface-850 px-4 py-2 text-xs font-medium text-ink-primary disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= activeBlockQuestions.length - 1}
                  onClick={() =>
                    setActiveIndex((i) =>
                      Math.min(activeBlockQuestions.length - 1, i + 1),
                    )
                  }
                  className="rounded-lg border border-surface-700 bg-surface-850 px-4 py-2 text-xs font-medium text-ink-primary disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </section>
          </div>
        )}

      {/* RESULTS & PER-DOCUMENT BREAKDOWN */}
      {phase === "results" && report && (
        <div className="space-y-6">
          <section
            className={`rounded-xl border p-6 ${
              report.passed
                ? "border-emerald-verified/50 bg-surface-900"
                : "border-signal/60 bg-surface-900"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {report.passed ? (
                  <ShieldCheck className="h-9 w-9 text-emerald-verified" />
                ) : (
                  <XCircle className="h-9 w-9 text-signal" />
                )}
                <div>
                  <p
                    className={`font-mono text-xs font-semibold uppercase tracking-wider ${
                      report.passed ? "text-emerald-verified" : "text-signal"
                    }`}
                  >
                    {report.passed
                      ? `PASS — Above ${report.passThreshold}% Threshold`
                      : `BELOW ${report.passThreshold}% PASS THRESHOLD`}
                  </p>
                  <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-ink-primary">
                    {report.overallPercentage}%{" "}
                    <span className="text-base text-ink-secondary">
                      ({report.scoreAwarded} / {report.maxMarks} marks)
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPhase("setup")}
                className="inline-flex items-center gap-2 rounded-lg border border-surface-700 bg-surface-850 px-4 py-2 text-xs font-semibold text-ink-primary hover:bg-surface-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>New Exam Simulation</span>
              </button>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-surface-700 bg-surface-950 p-4">
                <p className="text-xs text-ink-secondary">Block 1</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink-primary">
                  {report.block1.percentage}% ({report.block1.scoreAwarded} /{" "}
                  {report.block1.maxMarks})
                </p>
              </div>
              <div className="rounded-lg border border-surface-700 bg-surface-950 p-4">
                <p className="text-xs text-ink-secondary">Block 2</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink-primary">
                  {report.block2.percentage}% ({report.block2.scoreAwarded} /{" "}
                  {report.block2.maxMarks})
                </p>
              </div>
            </div>
          </section>

          {/* Per-Document Score Breakdown */}
          <section className="rounded-xl border border-surface-700 bg-surface-900 p-6">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              <FileBarChart className="h-4 w-4 text-amber-alert" />
              <span>Per-Document Score Breakdown</span>
            </div>

            <div className="mt-4 space-y-3">
              {report.documentBreakdown.map((doc) => {
                const passing = doc.percentage >= report.passThreshold;
                return (
                  <div
                    key={doc.docKey}
                    className="rounded-lg border border-surface-700 bg-surface-950 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-surface-700 bg-surface-850 px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
                          {doc.docCategory}
                        </span>
                        <span className="font-semibold text-ink-primary">
                          {doc.docTitle}
                        </span>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          passing ? "text-emerald-verified" : "text-signal"
                        }`}
                      >
                        {doc.percentage}% ({doc.scoreAwarded}/{doc.maxMarks})
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-800">
                      <div
                        className={`h-full rounded-full ${
                          passing ? "bg-emerald-verified" : "bg-signal"
                        }`}
                        style={{
                          width: `${Math.min(100, Math.max(0, doc.percentage))}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Per-Question Review */}
          <section className="space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-wider text-ink-muted">
              Question-by-Question Review ({report.results.length})
            </h2>
            {report.results.map((item, idx) => (
              <article
                key={item.questionId}
                className="rounded-xl border border-surface-700 bg-surface-900 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {item.scoreAwarded >= item.maxMarks * 0.7 ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-verified" />
                    ) : (
                      <XCircle className="h-4 w-4 text-signal" />
                    )}
                    <span className="font-mono text-xs text-ink-muted">
                      Q{idx + 1} • Block {item.block} • {item.type}
                    </span>
                    <span className="rounded border border-surface-700 bg-surface-950 px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
                      {item.docTitle}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-ink-primary">
                    {item.scoreAwarded} / {item.maxMarks}
                  </span>
                </div>

                <p className="mt-3 text-sm font-medium text-ink-primary">
                  {item.prompt}
                </p>

                <div className="mt-3 grid gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded-lg border border-surface-700 bg-surface-950 p-3">
                    <p className="font-mono text-[10px] uppercase text-ink-muted">
                      Your Answer
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-ink-secondary">
                      {item.userAnswer || "(Unanswered)"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-surface-700 bg-surface-950 p-3">
                    <p className="font-mono text-[10px] uppercase text-ink-muted">
                      Model Answer
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-ink-secondary">
                      {item.modelAnswer}
                    </p>
                  </div>
                </div>

                {item.feedback && (
                  <p className="mt-3 text-xs text-ink-secondary">
                    <strong className="text-ink-primary">Assessor:</strong>{" "}
                    {item.feedback}
                  </p>
                )}

                {item.blindSpotTags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {item.blindSpotTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-amber-alert/40 bg-amber-alert/10 px-2 py-0.5 font-mono text-[10px] text-amber-alert"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
