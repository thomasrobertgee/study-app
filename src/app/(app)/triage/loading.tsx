export default function TriageLoading() {
  return (
    <div
      className="space-y-6 animate-pulse"
      aria-busy="true"
      aria-label="Loading question triage"
    >
      <header className="space-y-2">
        <div className="h-3 w-40 rounded bg-surface-800" />
        <div className="h-7 w-48 rounded bg-surface-800" />
      </header>

      {/* Tabs / Summary Strip */}
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-9 w-28 rounded-lg border border-surface-700 bg-surface-900"
          />
        ))}
      </div>

      {/* Triage Queue Cards */}
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-surface-700 bg-surface-900 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="h-5 w-24 rounded-full bg-surface-800" />
                <div className="h-5 w-20 rounded-full bg-surface-800" />
              </div>
              <div className="h-4 w-32 rounded bg-surface-850" />
            </div>

            {/* Responsive comparison grid */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-surface-700 bg-surface-850 p-3.5 space-y-2">
                <div className="h-3 w-28 rounded bg-surface-800" />
                <div className="h-3.5 w-full rounded bg-surface-800" />
                <div className="h-3.5 w-4/5 rounded bg-surface-800" />
              </div>
              <div className="rounded-lg border border-surface-700 bg-surface-850 p-3.5 space-y-2">
                <div className="h-3 w-28 rounded bg-surface-800" />
                <div className="h-3.5 w-full rounded bg-surface-800" />
                <div className="h-3.5 w-4/5 rounded bg-surface-800" />
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="h-10 w-full rounded-lg bg-surface-800 sm:w-36" />
              <div className="h-10 w-full rounded-lg bg-surface-850 border border-surface-700 sm:w-28" />
              <div className="h-10 w-full rounded-lg bg-surface-850 border border-surface-700 sm:w-28" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
