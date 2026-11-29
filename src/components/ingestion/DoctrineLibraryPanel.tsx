"use client";

import { useState } from "react";
import {
  BookOpen,
  Loader2,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import type { DoctrineDocSummary } from "@/lib/ingestion/triage-data";

interface DoctrineLibraryPanelProps {
  docs: DoctrineDocSummary[];
  onRefresh: () => Promise<void>;
}

export function DoctrineLibraryPanel({
  docs,
  onRefresh,
}: DoctrineLibraryPanelProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleDelete(docId: string) {
    setDeletingId(docId);
    try {
      const response = await fetch(
        `/api/ingestion/doctrine?id=${encodeURIComponent(docId)}`,
        { method: "DELETE" },
      );
      if (response.ok) {
        await onRefresh();
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function handleGenerateGapQuestions(docId: string) {
    setGeneratingId(docId);
    setBanner(null);
    try {
      const response = await fetch("/api/ingestion/generate-questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docId, count: 8 }),
      });

      const payload = (await response.json()) as {
        docTitle?: string;
        queuedForTriage?: number;
        duplicateFlagged?: number;
        error?: string;
      };

      if (!response.ok) {
        setBanner({
          type: "error",
          text: payload.error ?? "Question generation failed.",
        });
      } else {
        setBanner({
          type: "success",
          text: `${payload.docTitle ?? "Document"}: generated ${payload.queuedForTriage ?? 0} questions for Unverified Triage${
            payload.duplicateFlagged
              ? ` (${payload.duplicateFlagged} duplicate review)`
              : ""
          }.`,
        });
        await onRefresh();
      }
    } catch {
      setBanner({
        type: "error",
        text: "Network error while generating gap-filler questions.",
      });
    } finally {
      setGeneratingId(null);
    }
  }

  return (
    <section className="rounded-xl border border-surface-700 bg-surface-900 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-700 pb-4">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-emerald-verified" />
          <h2 className="text-sm font-semibold text-ink-primary">
            Indexed Doctrine Library ({docs.length})
          </h2>
          <span className="font-mono text-xs text-ink-muted">
            • {docs.reduce((sum, d) => sum + d.chunk_count, 0)} chunks
          </span>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-surface-700 bg-surface-950 px-3 py-1.5 font-mono text-[11px] text-ink-secondary">
          <Terminal className="h-3.5 w-3.5 text-ink-muted" />
          <span>
            Drop files in <code className="text-ink-primary">study-material/</code>{" "}
            &amp; run <code className="text-signal">npm run ingest</code>
          </span>
        </div>
      </div>

      {banner && (
        <div
          className={`mt-4 rounded-lg border px-3 py-2 text-xs ${
            banner.type === "success"
              ? "border-emerald-verified/40 bg-emerald-verified/10 text-emerald-verified"
              : "border-signal/50 bg-signal-muted/40 text-ink-primary"
          }`}
        >
          {banner.text}
        </div>
      )}

      {docs.length === 0 ? (
        <p className="mt-4 text-xs text-ink-muted">
          No doctrine documents indexed yet. Drop PDF, DOCX, TXT, or CSV files
          into <code className="font-mono text-ink-primary">study-material/</code>{" "}
          and run <code className="font-mono text-ink-primary">npm run ingest</code>.
        </p>
      ) : (
        <ul className="mt-4 grid gap-2.5 lg:grid-cols-2">
          {docs.map((doc) => {
            const isGenerating = generatingId === doc.id;
            return (
              <li
                key={doc.id}
                className="flex flex-col gap-2.5 rounded-lg border border-surface-700 bg-surface-950 p-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-3.5 sm:py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-ink-primary">
                      {doc.title}
                    </p>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        doc.verified_question_count > 0
                          ? "border-emerald-verified/40 bg-emerald-verified/10 text-emerald-verified"
                          : "border-amber-alert/40 bg-amber-alert/10 text-amber-alert"
                      }`}
                    >
                      {doc.verified_question_count} verified Qs
                    </span>
                    {doc.pending_question_count > 0 && (
                      <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                        +{doc.pending_question_count} triage
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                    {doc.category} • {doc.chunk_count} chunks
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 sm:shrink-0">
                  <button
                    type="button"
                    disabled={
                      isGenerating ||
                      generatingId !== null ||
                      doc.chunk_count === 0
                    }
                    onClick={() => void handleGenerateGapQuestions(doc.id)}
                    title="Generate 5–10 exam-style questions from under-tested chunks"
                    className="inline-flex items-center gap-1.5 rounded-md border border-surface-700 bg-surface-850 px-2.5 py-1.5 text-[11px] font-medium text-ink-primary transition-colors hover:border-amber-alert/60 hover:bg-surface-800 disabled:opacity-45"
                  >
                    {isGenerating ? (
                      <Loader2 className="h-3 w-3 animate-spin text-amber-alert" />
                    ) : (
                      <Sparkles className="h-3 w-3 text-amber-alert" />
                    )}
                    <span>
                      {isGenerating ? "Generating..." : "Generate Qs"}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={deletingId === doc.id || isGenerating}
                    onClick={() => void handleDelete(doc.id)}
                    title="Delete doctrine document"
                    className="rounded p-1.5 text-ink-muted transition-colors hover:bg-surface-850 hover:text-signal disabled:opacity-50"
                  >
                    {deletingId === doc.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
