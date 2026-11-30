export default function DashboardLoading() {
  return (
    <div
      className="space-y-6 animate-pulse"
      aria-busy="true"
      aria-label="Loading dashboard analytics"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-3 w-36 rounded bg-surface-800" />
          <div className="h-7 w-56 rounded bg-surface-800" />
        </div>
        <div className="h-9 w-36 rounded-lg border border-surface-700 bg-surface-900" />
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-surface-700 bg-surface-900 p-4 space-y-3"
          >
            <div className="h-3 w-24 rounded bg-surface-800" />
            <div className="h-7 w-20 rounded bg-surface-800" />
            <div className="h-3 w-32 rounded bg-surface-850" />
          </div>
        ))}
      </div>

      {/* Main Analytics Grid */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-surface-700 bg-surface-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="h-4 w-44 rounded bg-surface-800" />
            <div className="h-5 w-20 rounded-full bg-surface-800" />
          </div>
          <div className="space-y-3 pt-2">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex justify-between">
                  <div className="h-3.5 w-48 rounded bg-surface-800" />
                  <div className="h-3.5 w-12 rounded bg-surface-800" />
                </div>
                <div className="h-2.5 w-full rounded-full bg-surface-850" />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-surface-700 bg-surface-900 p-5 space-y-4">
          <div className="h-4 w-36 rounded bg-surface-800" />
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-surface-700 bg-surface-850 p-3 space-y-2"
              >
                <div className="h-3.5 w-2/3 rounded bg-surface-800" />
                <div className="h-3 w-1/2 rounded bg-surface-800" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom List */}
      <div className="rounded-xl border border-surface-700 bg-surface-900 p-5 space-y-3">
        <div className="h-4 w-48 rounded bg-surface-800" />
        <div className="h-14 w-full rounded-lg border border-surface-700 bg-surface-850" />
        <div className="h-14 w-full rounded-lg border border-surface-700 bg-surface-850" />
      </div>
    </div>
  );
}
