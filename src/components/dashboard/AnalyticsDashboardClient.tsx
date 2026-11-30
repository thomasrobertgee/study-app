"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Flame,
  Monitor,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  DashboardAnalyticsPayload,
  MasteryStatus,
} from "@/lib/analytics/dashboard-data";

interface AnalyticsDashboardClientProps {
  analytics: DashboardAnalyticsPayload;
  schemaReady: boolean;
}

const MASTERY_BADGE: Record<
  MasteryStatus,
  { label: string; badgeClass: string; barClass: string }
> = {
  weak: {
    label: "Weak (<70%)",
    badgeClass: "border-signal/50 bg-signal-muted/50 text-signal",
    barClass: "bg-signal",
  },
  borderline: {
    label: "Borderline (70–84%)",
    badgeClass: "border-amber-alert/50 bg-amber-alert/15 text-amber-alert",
    barClass: "bg-amber-alert",
  },
  strong: {
    label: "Strong (85%+)",
    badgeClass:
      "border-emerald-verified/50 bg-emerald-verified/15 text-emerald-verified",
    barClass: "bg-emerald-verified",
  },
  untested: {
    label: "Untested",
    badgeClass: "border-surface-700 bg-surface-850 text-ink-muted",
    barClass: "bg-surface-700",
  },
};

const FORMAT_BAR_COLORS: Record<string, string> = {
  mcq: "#38BDF8",
  fill_gap: "#F59E0B",
  short_answer: "#10B981",
};

function TrajectoryTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | null; color?: string }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  return (
    <div className="rounded-lg border border-surface-700 bg-surface-950 px-3 py-2 text-xs shadow-xl">
      <p className="font-mono text-[11px] font-semibold text-ink-primary">
        {label}
      </p>
      <div className="mt-1 space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="text-ink-secondary">{entry.name}:</span>
            <span
              className="font-mono font-semibold tabular-nums"
              style={{ color: entry.color }}
            >
              {entry.value !== null && entry.value !== undefined
                ? `${entry.value}%`
                : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FormatTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{
    payload?: { label: string; accuracyPercent: number | null; attempts: number };
  }>;
}) {
  const row = payload?.[0]?.payload;
  if (!active || !row) {
    return null;
  }

  return (
    <div className="rounded-lg border border-surface-700 bg-surface-950 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-ink-primary">{row.label}</p>
      <p className="mt-1 font-mono text-ink-secondary">
        Accuracy:{" "}
        <span className="text-ink-primary">
          {row.accuracyPercent !== null ? `${row.accuracyPercent}%` : "—"}
        </span>
      </p>
      <p className="font-mono text-[11px] text-ink-muted">
        {row.attempts} attempts
      </p>
    </div>
  );
}

export function AnalyticsDashboardClient({
  analytics,
  schemaReady,
}: AnalyticsDashboardClientProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const {
    summary,
    highYieldReadiness,
    highYieldGaps,
    trajectory,
    doctrineMastery,
    formatBreakdown,
    blindSpots,
    blindSpotSummary,
  } = analytics;

  const formatChartData = formatBreakdown.map((item) => ({
    ...item,
    chartAccuracy: item.accuracyPercent ?? 0,
  }));

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-ink-muted">
            Operational Readiness & Telemetry
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
            FRV SO Stage 1 Dashboard
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/study"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-signal px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-hover"
          >
            <span>Start Due Queue ({summary.dueNow})</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      {!schemaReady && (
        <div className="rounded-xl border border-amber-alert/40 bg-amber-alert/10 p-4 text-xs text-ink-primary">
          <p className="font-semibold text-amber-alert">
            Database schema not detected
          </p>
          <p className="mt-1 text-ink-secondary">
            Apply the SQL migrations in{" "}
            <code className="font-mono text-ink-primary">
              supabase/migrations/
            </code>{" "}
            to activate live readiness telemetry.
          </p>
        </div>
      )}

      {/* Compact KPI Strip */}
      <section
        aria-label="Summary metrics"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4"
      >
        <div className="rounded-xl border border-surface-700 bg-surface-900 p-4">
          <p className="text-xs text-ink-secondary">Due Now</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-signal">
            {summary.dueNow}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">FSRS cards ready</p>
        </div>

        <div className="rounded-xl border border-surface-700 bg-surface-900 p-4">
          <p className="text-xs text-ink-secondary">7-Day Accuracy</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              summary.rolling7dAccuracy === null
                ? "text-ink-muted"
                : summary.rolling7dAccuracy >= 85
                  ? "text-emerald-verified"
                  : summary.rolling7dAccuracy >= 70
                    ? "text-amber-alert"
                    : "text-signal"
            }`}
          >
            {summary.rolling7dAccuracy !== null
              ? `${summary.rolling7dAccuracy}%`
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            {summary.unaidedAttempts} unaided
            {summary.researchedAttempts > 0
              ? ` • ${summary.researchedAttempts} researched`
              : ""}
          </p>
        </div>

        <div className="rounded-xl border border-surface-700 bg-surface-900 p-4">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs text-ink-secondary">High-Yield (67%+)</p>
            <Link
              href="/study?highYield=true"
              className="font-mono text-[10px] text-rose-300 hover:underline"
            >
              Drill →
            </Link>
          </div>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              highYieldReadiness.accuracyPercent === null
                ? "text-ink-muted"
                : highYieldReadiness.accuracyPercent >= 85
                  ? "text-emerald-verified"
                  : highYieldReadiness.accuracyPercent >= 70
                    ? "text-amber-alert"
                    : "text-signal"
            }`}
          >
            {highYieldReadiness.accuracyPercent !== null
              ? `${highYieldReadiness.accuracyPercent}%`
              : "—"}
          </p>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-800">
            <div
              className={`h-full rounded-full ${
                highYieldReadiness.accuracyPercent === null
                  ? "bg-surface-700"
                  : highYieldReadiness.accuracyPercent >= 85
                    ? "bg-emerald-verified"
                    : highYieldReadiness.accuracyPercent >= 70
                      ? "bg-amber-alert"
                      : "bg-signal"
              }`}
              style={{
                width: `${
                  highYieldReadiness.accuracyPercent !== null
                    ? Math.min(100, Math.max(4, highYieldReadiness.accuracyPercent))
                    : 0
                }%`,
              }}
            />
          </div>
          <p className="mt-1 text-[11px] text-ink-muted">
            {highYieldReadiness.testedCount}/{highYieldReadiness.verifiedCount}{" "}
            Qs • {highYieldReadiness.unaidedAttempts} attempts
          </p>
        </div>

        <div className="rounded-xl border border-surface-700 bg-surface-900 p-4">
          <p className="text-xs text-ink-secondary">Verified Bank</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-verified">
            {summary.verifiedBank}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Across {summary.totalDocs} doctrine docs
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-surface-700 bg-surface-900 p-4 sm:col-span-1">
          <p className="text-xs text-ink-secondary">Active Leeches</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-amber-alert">
            {summary.leechCount}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">lapse_count ≥ 3</p>
        </div>
      </section>

      {/* Mobile-only desktop-upload reminder */}
      <div className="flex items-start gap-3 rounded-xl border border-surface-700 bg-surface-900 p-4 md:hidden">
        <Monitor className="mt-0.5 h-5 w-5 shrink-0 text-ink-secondary" />
        <div className="text-xs leading-relaxed text-ink-secondary">
          <p className="font-semibold text-ink-primary">
            Manage Triage on Desktop
          </p>
          <p className="mt-0.5">
            Local CLI ingestion and question triage are managed on desktop.
          </p>
        </div>
      </div>

      {/* 4 Core Analytics Panels: 1-col mobile, 2-col desktop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* PANEL 1: Readiness Trajectory */}
        <section className="flex flex-col rounded-xl border border-surface-700 bg-surface-900 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-700 pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-semibold text-ink-primary">
                Readiness Trajectory
              </h2>
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-sky-400">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                7d
              </span>
              <span className="inline-flex items-center gap-1.5 text-ink-primary">
                <span className="h-2 w-2 rounded-full bg-ink-primary" />
                14d
              </span>
            </div>
          </div>

          <p className="mt-2 text-xs text-ink-secondary">
            Rolling 7-day and 14-day unaided recall accuracy against the 70%
            Pass Floor and 85% Top 60 Target.
          </p>

          <div className="mt-4 h-64 w-full">
            {trajectory.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-surface-700 bg-surface-950 p-6 text-center text-xs text-ink-muted">
                No logged attempts yet. Complete cards in Study or Exam Sim to
                plot your rolling readiness curve.
              </div>
            ) : !mounted ? (
              <div className="h-full w-full animate-pulse rounded-lg bg-surface-950" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={trajectory}
                  margin={{ top: 10, right: 16, left: -16, bottom: 0 }}
                >
                  <CartesianGrid stroke="#1F222A" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#6C7280", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "#2A2E39" }}
                    minTickGap={24}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 70, 85, 100]}
                    tick={{ fill: "#6C7280", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "#2A2E39" }}
                    unit="%"
                  />
                  <Tooltip content={<TrajectoryTooltip />} />
                  <ReferenceLine
                    y={70}
                    stroke="#F59E0B"
                    strokeDasharray="4 4"
                    label={{
                      value: "70% Pass Floor",
                      position: "insideTopLeft",
                      fill: "#F59E0B",
                      fontSize: 10,
                    }}
                  />
                  <ReferenceLine
                    y={85}
                    stroke="#10B981"
                    strokeDasharray="4 4"
                    label={{
                      value: "85% Top 60",
                      position: "insideTopRight",
                      fill: "#10B981",
                      fontSize: 10,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="rolling14d"
                    name="14-Day"
                    stroke="#F4F5F7"
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="rolling7d"
                    name="7-Day"
                    stroke="#38BDF8"
                    strokeWidth={2.5}
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* PANEL 2: Doctrine Mastery Heatmap */}
        <section className="flex flex-col rounded-xl border border-surface-700 bg-surface-900 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-700 pb-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-emerald-verified" />
              <h2 className="text-sm font-semibold text-ink-primary">
                Doctrine Mastery Heatmap
              </h2>
            </div>
            <span className="font-mono text-[11px] text-ink-muted">
              Click any doc to drill
            </span>
          </div>

          <p className="mt-2 text-xs text-ink-secondary">
            Weak (&lt;70%), Borderline (70–84%), and Strong (85%+) mastery across
            all uploaded Official Doctrine PDFs.
          </p>

          <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
            {doctrineMastery.length === 0 ? (
              <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-surface-700 bg-surface-950 p-6 text-center text-xs text-ink-muted">
                No official doctrine PDFs uploaded yet.
              </div>
            ) : (
              doctrineMastery.map((doc) => {
                const style = MASTERY_BADGE[doc.status];
                const barWidth =
                  doc.accuracyPercent !== null
                    ? Math.min(100, Math.max(4, doc.accuracyPercent))
                    : 0;

                return (
                  <Link
                    key={doc.docId}
                    href={`/study?docId=${encodeURIComponent(doc.docId)}`}
                    className="group block rounded-lg border border-surface-700 bg-surface-950 p-3 transition-colors hover:border-signal/60 hover:bg-surface-850"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 rounded border border-surface-700 bg-surface-900 px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                          {doc.category}
                        </span>
                        <span className="truncate text-xs font-semibold text-ink-primary group-hover:text-white">
                          {doc.title}
                        </span>
                      </div>

                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${style.badgeClass}`}
                      >
                        {doc.accuracyPercent !== null
                          ? `${doc.accuracyPercent}%`
                          : style.label}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-800">
                        <div
                          className={`h-full rounded-full ${style.barClass}`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-muted">
                        {doc.attemptCount} attempts •{" "}
                        {doc.verifiedQuestionCount} Qs
                      </span>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </section>

        {/* PANEL 3: Format Breakdown */}
        <section className="flex flex-col rounded-xl border border-surface-700 bg-surface-900 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-surface-700 pb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-amber-alert" />
              <h2 className="text-sm font-semibold text-ink-primary">
                Format Breakdown
              </h2>
            </div>
            <span className="font-mono text-[11px] text-ink-muted">
              MCQ • Fill Gap • Short Answer
            </span>
          </div>

          <div className="mt-4 h-44 w-full">
            {summary.unaidedAttempts === 0 ? (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-surface-700 bg-surface-950 p-6 text-center text-xs text-ink-muted">
                Format accuracy bars will populate after your first graded
                questions.
              </div>
            ) : !mounted ? (
              <div className="h-full w-full animate-pulse rounded-lg bg-surface-950" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={formatChartData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid stroke="#1F222A" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#A1A7B5", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "#2A2E39" }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 50, 70, 100]}
                    tick={{ fill: "#6C7280", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "#2A2E39" }}
                    unit="%"
                  />
                  <Tooltip content={<FormatTooltip />} />
                  <ReferenceLine
                    y={70}
                    stroke="#F59E0B"
                    strokeDasharray="4 4"
                  />
                  <Bar dataKey="chartAccuracy" radius={[6, 6, 0, 0]} maxBarSize={56}>
                    {formatChartData.map((entry) => (
                      <Cell
                        key={entry.type}
                        fill={FORMAT_BAR_COLORS[entry.type] ?? "#E11D48"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2.5">
            {formatBreakdown.map((item) => (
              <div
                key={item.type}
                className="rounded-lg border border-surface-700 bg-surface-950 p-3"
              >
                <p className="truncate text-[11px] font-medium text-ink-secondary">
                  {item.label}
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink-primary">
                  {item.accuracyPercent !== null
                    ? `${item.accuracyPercent}%`
                    : "—"}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-ink-muted">
                  Avg:{" "}
                  {item.avgScoreAwarded !== null && item.avgMaxMarks !== null
                    ? `${item.avgScoreAwarded}/${item.avgMaxMarks}`
                    : "—"}
                </p>
                <p className="font-mono text-[10px] text-ink-muted">
                  {item.attempts} attempts
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* PANEL 4: AI Recurring Blind Spots & Leeches */}
        <section className="flex flex-col justify-between rounded-xl border border-surface-700 bg-surface-900 p-5 sm:p-6">
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-surface-700 pb-3">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-signal" />
                <h2 className="text-sm font-semibold text-ink-primary">
                  AI Recurring Blind Spots & Leeches
                </h2>
              </div>
              <span className="font-mono text-[11px] text-ink-muted">
                Top 5 tags
              </span>
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-lg border border-surface-700 bg-surface-950 px-3 py-2.5 text-xs text-ink-primary">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-alert" />
              <span>{blindSpotSummary}</span>
            </div>

            <div className="mt-3 space-y-2">
              {blindSpots.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-muted">
                  No blind-spot tags recorded yet.
                </p>
              ) : (
                blindSpots.map((spot, idx) => {
                  const maxCount = blindSpots[0]?.count || 1;
                  const pct = Math.round((spot.count / maxCount) * 100);
                  return (
                    <div
                      key={spot.tag}
                      className="rounded-lg border border-surface-800 bg-surface-950 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink-primary">
                          {idx + 1}. {spot.tag}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-amber-alert">
                          {spot.count}× • {spot.marksDropped} marks dropped
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-800">
                        <div
                          className="h-full rounded-full bg-amber-alert"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Leech Drill Quick-Launch Card */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-alert/40 bg-amber-alert/10 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-alert/40 bg-surface-950 text-amber-alert">
                <Flame className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-ink-primary">
                  Leech Drill ({summary.leechCount}{" "}
                  {summary.leechCount === 1 ? "question" : "questions"})
                </p>
                <p className="text-[11px] text-ink-secondary">
                  Items with <code className="font-mono">lapse_count ≥ 3</code>{" "}
                  + AI memory hooks
                </p>
              </div>
            </div>

            <Link
              href="/study?mode=leech"
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-alert px-3.5 py-2 text-xs font-semibold text-surface-950 transition-opacity hover:opacity-90"
            >
              <span>Launch Leech Drill</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </div>

      {/* PANEL 5: Smyrk 2024 High-Yield Gaps (67%-100% topics with 0-1 verified questions) */}
      <section className="rounded-xl border border-surface-700 bg-surface-900 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-700 pb-3">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-rose-400" />
            <h2 className="text-sm font-semibold text-ink-primary">
              High-Yield Gaps (Ben Smyrk 67%–100%)
            </h2>
          </div>
          <span className="font-mono text-[11px] text-ink-muted">
            {highYieldGaps.length === 0
              ? "All high-yield topics covered (2+ Qs)"
              : `${highYieldGaps.length} topics with 0–1 verified Qs`}
          </span>
        </div>

        <p className="mt-2 text-xs text-ink-secondary">
          Topics appearing in 67%–100% of recent FRV SO1 exams that currently
          have zero or one verified question in your bank.
        </p>

        {highYieldGaps.length === 0 ? (
          <div className="mt-4 rounded-lg border border-emerald-verified/35 bg-emerald-verified/10 px-4 py-3 text-xs text-emerald-verified">
            All 67%–100% Smyrk topics currently have at least 2 verified
            questions.
          </div>
        ) : (
          <div className="mt-4 grid max-h-64 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {highYieldGaps.map((gap) => (
              <div
                key={gap.topic}
                className="flex items-center justify-between gap-2 rounded-lg border border-surface-700 bg-surface-950 px-3 py-2.5 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <p className="truncate font-medium text-ink-primary">
                    {gap.topic}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                        gap.probability >= 83
                          ? "border-rose-500/45 bg-rose-500/15 text-rose-300"
                          : "border-amber-alert/45 bg-amber-alert/15 text-amber-alert"
                      }`}
                    >
                      {gap.probability}% Prob
                    </span>
                    {gap.isTrending && (
                      <span className="rounded border border-orange-400/45 bg-orange-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-orange-300">
                        Trending
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    gap.verifiedCount === 0
                      ? "border-signal/45 bg-signal-muted/40 text-signal"
                      : "border-amber-alert/45 bg-amber-alert/10 text-amber-alert"
                  }`}
                >
                  {gap.verifiedCount} {gap.verifiedCount === 1 ? "Q" : "Qs"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
