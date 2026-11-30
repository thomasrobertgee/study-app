export default function SearchLoading() {
  return (
    <div
      className="mx-auto max-w-4xl space-y-6 animate-pulse"
      aria-busy="true"
      aria-label="Loading doctrine search"
    >
      <header className="space-y-2">
        <div className="h-3 w-36 rounded bg-surface-800" />
        <div className="h-7 w-52 rounded bg-surface-800" />
        <div className="h-4 w-80 max-w-full rounded bg-surface-850" />
      </header>

      {/* Search Bar & Category Pills */}
      <div className="rounded-xl border border-surface-700 bg-surface-900 p-4 space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="h-10 flex-1 rounded-lg border border-surface-700 bg-surface-850" />
          <div className="h-10 w-full rounded-lg bg-surface-800 sm:w-36" />
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div
              key={idx}
              className="h-7 w-16 rounded-full border border-surface-700 bg-surface-850"
            />
          ))}
        </div>
      </div>

      {/* Results Placeholder */}
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-surface-700 bg-surface-900 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="h-4 w-48 rounded bg-surface-800" />
              <div className="h-5 w-16 rounded-full bg-surface-800" />
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-full rounded bg-surface-850" />
              <div className="h-3.5 w-5/6 rounded bg-surface-850" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
