import Link from "next/link";
import { WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface-950 px-6 text-center">
      <div className="w-full max-w-sm rounded-xl border border-surface-700 bg-surface-900 p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-surface-700 bg-surface-850 text-amber-alert">
          <WifiOff className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-semibold tracking-tight text-ink-primary">
          Connection Offline
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          FRV SO1 Study Vault needs a connection to sync your FSRS queue,
          doctrine vectors, and AI grading.
        </p>
        <Link
          href="/study"
          className="mt-6 inline-flex w-full items-center justify-center rounded-lg bg-signal px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-signal-hover"
        >
          Retry Connection
        </Link>
      </div>
    </main>
  );
}
