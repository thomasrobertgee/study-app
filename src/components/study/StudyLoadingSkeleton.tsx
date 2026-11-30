interface StudyLoadingSkeletonProps {
  mode?: "study" | "sprint";
}

export function StudyLoadingSkeleton({
  mode = "study",
}: StudyLoadingSkeletonProps) {
  return (
    <div
      className="mx-auto max-w-4xl space-y-5 animate-pulse"
      aria-busy="true"
      aria-label={mode === "sprint" ? "Loading 10-minute sprint" : "Loading study queue"}
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-3 w-28 rounded bg-surface-800" />
          <div className="h-6 w-52 rounded bg-surface-800 sm:h-7" />
        </div>
        <div className="h-9 w-36 rounded-lg border border-surface-700 bg-surface-900" />
      </div>

      {/* Mode & Type filter pills */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="h-8 w-28 rounded-lg bg-surface-850 border border-surface-700" />
        <div className="h-8 w-28 rounded-lg bg-surface-850 border border-surface-700" />
        <div className="h-8 w-24 rounded-lg bg-surface-850 border border-surface-700" />
      </div>

      {mode === "study" && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-8 w-20 rounded-full bg-surface-850 border border-surface-700" />
          <div className="h-8 w-20 rounded-full bg-surface-850 border border-surface-700" />
          <div className="h-8 w-24 rounded-full bg-surface-850 border border-surface-700" />
          <div className="h-8 w-32 rounded-full bg-surface-850 border border-surface-700" />
        </div>
      )}

      {/* Main question card */}
      <div className="rounded-xl border border-surface-700 bg-surface-900 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-800 pb-4">
          <div className="flex items-center gap-2">
            <div className="h-5 w-20 rounded-full bg-surface-800" />
            <div className="h-5 w-28 rounded-full bg-surface-800" />
          </div>
          <div className="h-4 w-24 rounded bg-surface-800" />
        </div>

        {/* Question prompt lines */}
        <div className="space-y-2.5">
          <div className="h-4 w-full rounded bg-surface-800" />
          <div className="h-4 w-11/12 rounded bg-surface-800" />
          <div className="h-4 w-3/4 rounded bg-surface-800" />
        </div>

        {/* Answer input / options placeholder */}
        <div className="space-y-2.5 pt-2">
          <div className="h-12 w-full rounded-lg border border-surface-700 bg-surface-850" />
          <div className="h-12 w-full rounded-lg border border-surface-700 bg-surface-850" />
          <div className="h-12 w-full rounded-lg border border-surface-700 bg-surface-850" />
          <div className="h-12 w-full rounded-lg border border-surface-700 bg-surface-850" />
        </div>

        {/* Confidence toggle + submit bar */}
        <div className="flex flex-col gap-3 border-t border-surface-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="h-10 w-full rounded-lg bg-surface-850 border border-surface-700 sm:w-72" />
          <div className="h-10 w-full rounded-lg bg-surface-800 sm:w-36" />
        </div>
      </div>
    </div>
  );
}
