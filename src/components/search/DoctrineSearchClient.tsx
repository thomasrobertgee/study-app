"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Filter,
  Loader2,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { DoctrineRagSynthesis } from "@/lib/ai/doctrine-rag";
import {
  buildDoctrineCategoryPills,
  classifyDoctrineGroup,
  type DoctrineGroup,
  type DoctrineLibraryDoc,
} from "@/lib/doctrine/categories";
import type { MatchDoctrineChunkRow } from "@/types/database";

interface DoctrineSearchClientProps {
  initialDocs: DoctrineLibraryDoc[];
  schemaReady: boolean;
}

const GROUP_BADGE_STYLES: Record<DoctrineGroup, string> = {
  OMS: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  OPP: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  OPG: "border-amber-alert/40 bg-amber-alert/15 text-amber-alert",
  ORG: "border-emerald-verified/40 bg-emerald-verified/15 text-emerald-verified",
  ORP: "border-violet-400/40 bg-violet-500/15 text-violet-300",
  POL: "border-orange-400/40 bg-orange-500/15 text-orange-300",
  SEMP: "border-teal-400/40 bg-teal-500/15 text-teal-300",
  "Legislation / Other":
    "border-surface-700 bg-surface-850 text-ink-secondary",
};

export function DoctrineSearchClient({
  initialDocs,
  schemaReady,
}: DoctrineSearchClientProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"All" | DoctrineGroup>("All");
  const [selectedDoc, setSelectedDoc] = useState<DoctrineLibraryDoc | null>(
    null,
  );
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [synthesis, setSynthesis] = useState<DoctrineRagSynthesis | null>(null);
  const [results, setResults] = useState<MatchDoctrineChunkRow[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const autoFilledQueryRef = useRef<string>("");

  const categoryPills = useMemo(
    () => buildDoctrineCategoryPills(initialDocs),
    [initialDocs],
  );

  const filteredDocs = useMemo(
    () =>
      category === "All"
        ? initialDocs
        : initialDocs.filter((doc) => doc.group === category),
    [category, initialDocs],
  );

  function handleSelectCategory(nextCategory: "All" | DoctrineGroup) {
    setCategory(nextCategory);
    if (
      selectedDoc &&
      nextCategory !== "All" &&
      selectedDoc.group !== nextCategory
    ) {
      setSelectedDoc(null);
    }
  }

  function handleSelectDoc(doc: DoctrineLibraryDoc) {
    setSelectedDoc(doc);
    setError(null);
    const trimmed = query.trim();
    if (!trimmed || query === autoFilledQueryRef.current) {
      const suggested = `Key OIC actions and requirements in ${doc.title}`;
      autoFilledQueryRef.current = suggested;
      setQuery(suggested);
    }
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    inputRef.current?.focus();
  }

  function handleClearSearch() {
    setQuery("");
    autoFilledQueryRef.current = "";
    setSelectedDoc(null);
    setSynthesis(null);
    setResults([]);
    setHasSearched(false);
    setError(null);
  }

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
          category: selectedDoc
            ? null
            : category === "All"
              ? null
              : category,
          docId: selectedDoc?.id ?? null,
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

  const showLibraryCards = !hasSearched || libraryOpen;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-ink-muted">
            Strict RAG • doctrine_chunks Only • gemini-3.5-flash-lite
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
            Strict Doctrine Search
          </h1>
        </div>
        <div className="font-mono text-xs text-ink-muted">
          Indexed Docs:{" "}
          <span className="font-semibold text-emerald-verified">
            {initialDocs.length}
          </span>
        </div>
      </header>

      {!schemaReady && (
        <div className="rounded-xl border border-amber-alert/40 bg-amber-alert/10 p-4 text-xs text-ink-primary">
          Apply the Supabase SQL migrations and ingest official doctrine PDFs
          before searching.
        </div>
      )}

      <form ref={formRef} onSubmit={handleSearch} className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              ref={inputRef}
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

        {/* Dynamic Category Filter Pills */}
        <div className="flex flex-wrap gap-2">
          {categoryPills.map((pill) => {
            const active = category === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => handleSelectCategory(pill.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-signal/60 bg-signal-muted/40 text-ink-primary"
                    : "border-surface-700 bg-surface-900 text-ink-secondary hover:bg-surface-850 hover:text-ink-primary"
                }`}
              >
                {pill.label}{" "}
                <span className="font-mono tabular-nums text-ink-muted">
                  ({pill.count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Document Scope Banner */}
        {selectedDoc && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-signal/40 bg-signal-muted/20 px-4 py-2.5 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <Filter className="h-3.5 w-3.5 shrink-0 text-signal" />
              <span className="font-mono text-[11px] uppercase tracking-wider text-signal">
                Scoped to:
              </span>
              <span className="truncate font-semibold text-ink-primary">
                [{selectedDoc.group}] {selectedDoc.title}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDoc(null)}
              className="inline-flex items-center gap-1 rounded-lg border border-surface-700 bg-surface-900 px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink-primary"
            >
              <X className="h-3 w-3" />
              <span>Clear Scope</span>
            </button>
          </div>
        )}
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

      {hasSearched && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs text-ink-muted">
              Showing doctrine results
              {selectedDoc ? ` for ${selectedDoc.title}` : ""}
            </span>
            <button
              type="button"
              onClick={handleClearSearch}
              className="inline-flex items-center gap-1.5 rounded-lg border border-surface-700 bg-surface-900 px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-850 hover:text-ink-primary"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear Search</span>
            </button>
          </div>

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
                  {synthesis.citations.map((cit) => {
                    const groupLabel = classifyDoctrineGroup({
                      title: cit.doc_title,
                      category: cit.doc_category,
                    });
                    return (
                      <span
                        key={cit.chunk_id}
                        className="rounded-md border border-surface-700 bg-surface-950 px-2.5 py-1 font-mono text-[11px] text-emerald-verified"
                      >
                        {groupLabel} • {cit.doc_title} (p. {cit.page_number})
                      </span>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {results.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                Matched Doctrine Chunks ({results.length})
              </h2>
              {results.map((chunk) => {
                const groupLabel = classifyDoctrineGroup({
                  title: chunk.doc_title,
                  category: chunk.doc_category,
                });
                return (
                  <article
                    key={chunk.id}
                    className="rounded-xl border border-surface-700 bg-surface-900 p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${GROUP_BADGE_STYLES[groupLabel]}`}
                        >
                          {groupLabel}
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
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Browsable Indexed Doctrine Library */}
      <section className="rounded-xl border border-surface-700 bg-surface-900/70 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-emerald-verified" />
            <h2 className="text-sm font-semibold text-ink-primary">
              Indexed Doctrine Library ({filteredDocs.length}
              {category !== "All" ? ` in ${category}` : ""})
            </h2>
          </div>

          {hasSearched ? (
            <button
              type="button"
              onClick={() => setLibraryOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-surface-700 bg-surface-950 px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
            >
              <span>{libraryOpen ? "Hide Library" : "Browse Library"}</span>
              {libraryOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          ) : (
            <span className="font-mono text-[11px] text-ink-muted">
              Click any doc to scope &amp; pre-fill query
            </span>
          )}
        </div>

        {showLibraryCards && (
          <div className="mt-4">
            {filteredDocs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-surface-700 bg-surface-950 p-6 text-center text-xs text-ink-muted">
                No indexed doctrine documents match this filter yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredDocs.map((doc) => {
                  const isSelected = selectedDoc?.id === doc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleSelectDoc(doc)}
                      className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors ${
                        isSelected
                          ? "border-signal bg-signal-muted/25"
                          : "border-surface-700 bg-surface-950 hover:border-signal/60 hover:bg-surface-850"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${GROUP_BADGE_STYLES[doc.group]}`}
                          >
                            {doc.group}
                          </span>
                          <FileText className="h-3.5 w-3.5 shrink-0 text-ink-muted group-hover:text-ink-secondary" />
                        </div>
                        <p className="text-xs font-semibold leading-snug text-ink-primary group-hover:text-white">
                          {doc.title}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-surface-800 pt-2 font-mono text-[11px] tabular-nums text-ink-muted">
                        <span>
                          {doc.pageCount}{" "}
                          {doc.pageCount === 1 ? "page" : "pages"}
                        </span>
                        <span>
                          {doc.chunkCount}{" "}
                          {doc.chunkCount === 1 ? "chunk" : "chunks"}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
