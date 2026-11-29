import Link from "next/link";
import { redirect } from "next/navigation";
import { Monitor } from "lucide-react";
import { IngestionHubClient } from "@/components/ingestion/IngestionHubClient";
import {
  createEmptyTriageSnapshot,
  fetchTriageSnapshot,
  type TriageSnapshotPayload,
} from "@/lib/ingestion/triage-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminEmail } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

async function loadInitialTriageData(): Promise<{
  data: TriageSnapshotPayload;
  schemaReady: boolean;
}> {
  try {
    const adminSupabase = createAdminClient();
    const data = await fetchTriageSnapshot(adminSupabase);
    return { data, schemaReady: true };
  } catch {
    return {
      data: createEmptyTriageSnapshot(),
      schemaReady: false,
    };
  }
}

export default async function TriagePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  if (!isAdminEmail(user.email)) {
    redirect("/dashboard");
  }

  const { data, schemaReady } = await loadInitialTriageData();

  return (
    <>
      {/* Mobile gate: question triage hidden on small screens */}
      <div className="md:hidden">
        <div className="rounded-xl border border-surface-700 bg-surface-900 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-surface-700 bg-surface-850 text-amber-alert">
            <Monitor className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-ink-primary">
            Review Triage on Desktop
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
            Question triage and local CLI ingestion (
            <code className="font-mono text-ink-primary">npm run ingest</code>)
            are managed on desktop so mobile stays strictly study-focused.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              href="/study"
              className="inline-flex w-full items-center justify-center rounded-lg bg-signal px-4 py-2.5 text-sm font-semibold text-white"
            >
              Return to Study Queue
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex w-full items-center justify-center rounded-lg border border-surface-700 bg-surface-850 px-4 py-2.5 text-sm font-medium text-ink-primary"
            >
              Go to Dashboard
            </Link>
          </div>
        </div>
      </div>

      {/* Desktop Lightweight Admin Triage View */}
      <div className="hidden space-y-6 md:block">
        <header>
          <p className="font-mono text-xs uppercase tracking-widest text-ink-muted">
            Admin Knowledge Control
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
            Question Triage
          </h1>
        </header>

        <IngestionHubClient initialData={data} schemaReady={schemaReady} />
      </div>
    </>
  );
}
