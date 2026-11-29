import { redirect } from "next/navigation";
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
    <div className="space-y-6">
      <header>
        <p className="font-mono text-xs uppercase tracking-widest text-ink-muted">
          Admin Knowledge Control
        </p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink-primary sm:text-2xl">
          Question Triage
        </h1>
      </header>

      <IngestionHubClient initialData={data} schemaReady={schemaReady} />
    </div>
  );
}
