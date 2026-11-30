import { Flame, TrendingUp } from "lucide-react";

interface ExamProbabilityBadgeProps {
  examProbability: number | null;
  isTrending?: boolean;
  probabilityTopic?: string | null;
}

function getProbabilityPillStyle(probability: number): string {
  if (probability >= 83) {
    return "border-rose-500/45 bg-rose-500/15 text-rose-300";
  }
  if (probability >= 67) {
    return "border-amber-alert/45 bg-amber-alert/15 text-amber-alert";
  }
  return "border-slate-500/40 bg-slate-500/15 text-slate-300";
}

export function ExamProbabilityBadge({
  examProbability,
  isTrending = false,
  probabilityTopic,
}: ExamProbabilityBadgeProps) {
  if (examProbability === null && !isTrending) {
    return null;
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {examProbability !== null && (
        <span
          title={probabilityTopic ? `Smyrk 2024: ${probabilityTopic}` : undefined}
          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${getProbabilityPillStyle(examProbability)}`}
        >
          {examProbability >= 83 && <Flame className="h-2.5 w-2.5 shrink-0" />}
          <span>{examProbability}% Prob</span>
        </span>
      )}

      {isTrending && (
        <span
          title="Trending in the last 2 FRV exams (Smyrk 2024)"
          className="inline-flex items-center gap-1 rounded border border-orange-400/45 bg-orange-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-orange-300"
        >
          <TrendingUp className="h-2.5 w-2.5 shrink-0" />
          <span>Trending</span>
        </span>
      )}
    </span>
  );
}
