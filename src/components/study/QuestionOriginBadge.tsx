import { BookOpen, FileText, RefreshCw, Sparkles } from "lucide-react";
import type { QuestionOriginInfo } from "@/lib/study/question-origin";

interface QuestionOriginBadgeProps {
  origin: QuestionOriginInfo;
}

const ORIGIN_STYLE_MAP = {
  past_exam: {
    Icon: FileText,
    pillClass: "border-surface-700 bg-surface-850/90 text-ink-secondary",
  },
  doctrine_mcq: {
    Icon: BookOpen,
    pillClass: "border-sky-400/35 bg-sky-500/10 text-sky-300",
  },
  ai_generated: {
    Icon: Sparkles,
    pillClass: "border-violet-400/35 bg-violet-500/10 text-violet-300",
  },
} as const;

export function QuestionOriginBadge({ origin }: QuestionOriginBadgeProps) {
  const style = ORIGIN_STYLE_MAP[origin.kind];
  const Icon = style.Icon;

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-medium ${style.pillClass}`}
      >
        <Icon className="h-3 w-3 shrink-0" />
        <span>{origin.label}</span>
      </span>

      {origin.triageUpdated && origin.triageLabel && (
        <span className="inline-flex items-center gap-1 rounded border border-emerald-verified/35 bg-emerald-verified/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-verified">
          <RefreshCw className="h-2.5 w-2.5 shrink-0" />
          <span>{origin.triageLabel}</span>
        </span>
      )}
    </span>
  );
}
