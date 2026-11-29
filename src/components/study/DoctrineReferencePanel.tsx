"use client";

import { useMemo, useState } from "react";
import { BookOpen, ChevronDown, ChevronUp } from "lucide-react";
import type { CitedDoctrineChunk } from "@/lib/study/queue";

const STOP_WORDS = new Set([
  "about",
  "after",
  "before",
  "being",
  "could",
  "ensure",
  "every",
  "first",
  "found",
  "from",
  "have",
  "into",
  "must",
  "only",
  "other",
  "shall",
  "should",
  "their",
  "there",
  "these",
  "those",
  "under",
  "using",
  "where",
  "which",
  "while",
  "with",
  "would",
]);

function extractHighlightTerms(sources: string[]): string[] {
  const counts = new Set<string>();
  for (const text of sources) {
    const words = text.match(/[A-Za-z0-9/-]{4,}/g) ?? [];
    for (const word of words) {
      const lower = word.toLowerCase();
      if (!STOP_WORDS.has(lower)) {
        counts.add(word);
      }
      if (counts.size >= 14) {
        break;
      }
    }
    if (counts.size >= 14) {
      break;
    }
  }
  return Array.from(counts);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function HighlightedExcerpt({
  text,
  terms,
}: {
  text: string;
  terms: string[];
}) {
  const parts = useMemo(() => {
    if (terms.length === 0) {
      return [text];
    }
    const pattern = new RegExp(
      `(${terms.map(escapeRegExp).join("|")})`,
      "gi",
    );
    return text.split(pattern);
  }, [text, terms]);

  const termSet = useMemo(
    () => new Set(terms.map((t) => t.toLowerCase())),
    [terms],
  );

  return (
    <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">
      {parts.map((part, idx) =>
        termSet.has(part.toLowerCase()) ? (
          <mark
            key={`${idx}-${part}`}
            className="rounded bg-amber-alert/25 px-0.5 font-medium text-ink-primary"
          >
            {part}
          </mark>
        ) : (
          <span key={`${idx}-${part}`}>{part}</span>
        ),
      )}
    </p>
  );
}

export function DoctrineReferenceList({
  chunks,
  highlightSources,
}: {
  chunks: CitedDoctrineChunk[];
  highlightSources: string[];
}) {
  const terms = useMemo(
    () => extractHighlightTerms(highlightSources),
    [highlightSources],
  );

  if (chunks.length === 0) {
    return (
      <div className="rounded-xl border border-surface-700 bg-surface-950 p-5 text-xs text-ink-muted">
        No official doctrine chunks are linked to this question yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {chunks.map((chunk) => (
        <article
          key={chunk.id}
          className="rounded-xl border border-surface-700 bg-surface-950 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-800 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="rounded border border-surface-700 bg-surface-850 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-verified">
                {chunk.doc_category}
              </span>
              <h3 className="text-xs font-semibold text-ink-primary">
                {chunk.doc_title}
              </h3>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-ink-muted">
              <span>p. {chunk.page_number}</span>
              {chunk.similarity !== null && (
                <span>• {(chunk.similarity * 100).toFixed(0)}%</span>
              )}
            </div>
          </div>

          <div className="mt-3">
            <HighlightedExcerpt text={chunk.content} terms={terms} />
          </div>
        </article>
      ))}
    </div>
  );
}

export function MobileDoctrineDrawer({
  chunks,
  highlightSources,
}: {
  chunks: CitedDoctrineChunk[];
  highlightSources: string[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-xl border border-surface-700 bg-surface-900 lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-ink-primary"
      >
        <span className="inline-flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-emerald-verified" />
          <span>View Official Doctrine ({chunks.length})</span>
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-ink-muted" />
        ) : (
          <ChevronDown className="h-4 w-4 text-ink-muted" />
        )}
      </button>

      {open && (
        <div className="border-t border-surface-700 p-4">
          <DoctrineReferenceList
            chunks={chunks}
            highlightSources={highlightSources}
          />
        </div>
      )}
    </div>
  );
}
