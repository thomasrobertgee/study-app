"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  Loader2,
  Search,
  Sparkles,
} from "lucide-react";
import type { DoctrineRagSynthesis } from "@/lib/ai/doctrine-rag";
import type { MatchDoctrineChunkRow } from "@/types/database";

const CATEGORIES = [
  "All",
  "OMS",
  "SEMP",
  "HAZMAT",
  "Fact Sheet",
  "Field Emergency Response Guide",
  "SOP",
];

export default function DoctrineSearchPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [synthesis, setSynthesis] = useState<DoctrineRagSynthesis | null>(null);
  const [results, setResults] = useState<MatchDoctrineChunkRow[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError("Enter at least 2 characters to search doctrine.");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/doctrine/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: trimmed,
          category: category === "All" ? null : category,
          matchCount: 5,
          matchThreshold: 0.38,
        }),
      });

      const payload = (await response.json()) as {
        synthesis?: DoctrineRagSynthesis;
        results?: MatchDoctrineChunkRow[];
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error ?? "Search request failed.");
        setSynthesis(null);
        setResults([]);
      } else {
        setSynthesis(payload.synthesis ?? null);
        setResults(payload.results ?? []);
      }
      setHasSearched(true);
    } catch {
      setError("Network error while querying doctrine vectors.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="font-mono text-xs uppercase tracking-widest text-ink-muted">
          Strict RAG • doctrine_chunks Only • gemini-3.5-flash-lite
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
          Strict Doctrine Search
        </h1>
      </header>

      <form onSubmit={handleSearch} className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask about OMS command handover, HAZMAT isolation distances, SEMP tiers..."
              className="w-full rounded-lg border border-surface-700 bg-surface-900 py-2.5 pl-10 pr-4 text-sm text-ink-primary placeholder:text-ink-muted focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-signal px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-hover disabled:opacity-60"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Synthesizing...</span>
              </>
            ) : (
              <span>Search Doctrine</span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-signal/60 bg-signal-muted/40 text-ink-primary"
                    : "border-surface-700 bg-surface-900 text-ink-secondary hover:bg-surface-850 hover:text-ink-primary"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-signal/50 bg-signal-muted/40 p-4 text-xs text-ink-primary"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
          <span>{error}</span>
        </div>
      )}

      {!hasSearched ? (
        <div className="rounded-xl border border-surface-700 bg-surface-900 p-8 text-center">
          <BookMarked className="mx-auto h-8 w-8 text-ink-muted" />
          <p className="mt-3 text-sm font-medium text-ink-primary">
            Zero-hallucination search across uploaded FRV PDFs
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Retrieves matching <code className="font-mono text-ink-primary">doctrine_chunks</code>{" "}
            via pgvector and synthesizes a concise cited answer using{" "}
            <code className="font-mono text-ink-primary">gemini-3.5-flash-lite</code>.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {synthesis && (
            <section
              className={`rounded-xl border p-5 ${
                synthesis.covered
                  ? "border-emerald-verified/40 bg-surface-900"
                  : "border-amber-alert/40 bg-amber-alert/10"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-700 pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                  {synthesis.covered ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-verified" />
                      <span className="text-emerald-verified">
                        Official Doctrine Synthesis
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-4 w-4 text-amber-alert" />
                      <span className="text-amber-alert">
                        Not Covered in Uploaded Doctrine
                      </span>
                    </>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
                  <Sparkles className="h-3 w-3" />
                  <span>gemini-3.5-flash-lite</span>
                </span>
              </div>

              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink-primary">
                {synthesis.answer}
              </p>

              {synthesis.citations.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {synthesis.citations.map((cit) => (
                    <span
                      key={cit.chunk_id}
                      className="rounded-md border border-surface-700 bg-surface-950 px-2.5 py-1 font-mono text-[11px] text-emerald-verified"
                    >
                      {cit.doc_category} • {cit.doc_title} (p. {cit.page_number})
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}

          {results.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                Matched Doctrine Chunks ({results.length})
              </h2>
              {results.map((chunk) => (
                <article
                  key={chunk.id}
                  className="rounded-xl border border-surface-700 bg-surface-900 p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md border border-surface-700 bg-surface-850 px-2 py-0.5 font-mono text-[11px] font-medium text-ink-primary">
                        {chunk.doc_category}
                      </span>
                      <h3 className="text-sm font-semibold text-ink-primary">
                        {chunk.doc_title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs text-ink-muted">
                      <span>p. {chunk.page_number}</span>
                      <span className="text-emerald-verified">
                        {(chunk.similarity * 100).toFixed(0)}% match
                      </span>
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink-secondary">
                    {chunk.content}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
