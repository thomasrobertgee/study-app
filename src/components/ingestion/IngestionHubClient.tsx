"use client";

import { useCallback, useState } from "react";
import { DoctrineLibraryPanel } from "@/components/ingestion/DoctrineLibraryPanel";
import { TriageQueue } from "@/components/ingestion/TriageQueue";
import type { TriageSnapshotPayload } from "@/lib/ingestion/triage-data";

export type InitialTriagePayload = TriageSnapshotPayload;

interface IngestionHubClientProps {
  initialData: InitialTriagePayload;
  schemaReady: boolean;
}

export function IngestionHubClient({
  initialData,
  schemaReady,
}: IngestionHubClientProps) {
  const [data, setData] = useState<InitialTriagePayload>(initialData);

  const refreshQueue = useCallback(async () => {
    const response = await fetch("/api/triage", { cache: "no-store" });
    if (!response.ok) {
      return;
    }
    const payload = (await response.json()) as InitialTriagePayload;
    setData(payload);
  }, []);

  return (
    <div className="space-y-6">
      {!schemaReady && (
        <div className="rounded-xl border border-amber-alert/40 bg-amber-alert/10 p-4 text-xs text-ink-primary">
          <p className="font-semibold text-amber-alert">
            Supabase SQL migrations required
          </p>
          <p className="mt-1 text-ink-secondary">
            Apply the migrations in{" "}
            <code className="font-mono text-ink-primary">
              supabase/migrations/
            </code>{" "}
            before running{" "}
            <code className="font-mono text-ink-primary">npm run ingest</code>.
          </p>
        </div>
      )}

      <TriageQueue
        counts={data.counts}
        outdated={data.outdated}
        duplicates={data.duplicates}
        unverified={data.unverified}
        onRefresh={refreshQueue}
      />

      <DoctrineLibraryPanel docs={data.docs} onRefresh={refreshQueue} />
    </div>
  );
}
