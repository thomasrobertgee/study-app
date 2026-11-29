"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Archive,
  BookOpenCheck,
  Check,
  CopyCheck,
  Edit3,
  HelpCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type { TriageQuestionItem } from "@/lib/ingestion/triage-data";
import type {
  FactCheckCitation,
  Json,
  QuestionStatus,
  QuestionType,
  SuggestedRewrite,
} from "@/types/database";

type ActiveTab = "outdated" | "duplicate_review" | "unverified";

interface EditDraft {
  questionId: string;
  mode: "update" | "merge";
  type: QuestionType;
  prompt: string;
  optionsText: string;
  model_answer: string;
  max_marks: number;
  source_reference: string;
}

interface TriageQueueProps {
  counts: Record<QuestionStatus, number>;
  outdated: TriageQuestionItem[];
  duplicates: TriageQuestionItem[];
  unverified: TriageQuestionItem[];
  onRefresh: () => Promise<void>;
}

function asOptionsArray(options: Json | null): string[] {
  if (!Array.isArray(options)) {
    return [];
  }
  return options.filter((item): item is string => typeof item === "string");
}

function asCitationsArray(raw: Json): FactCheckCitation[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw as unknown as FactCheckCitation[];
}

function QuestionSnapshot({
  label,
  badgeClass,
  type,
  prompt,
  options,
  modelAnswer,
  maxMarks,
  sourceReference,
}: {
  label: string;
  badgeClass: string;
  type: QuestionType;
  prompt: string;
  options: string[];
  modelAnswer: string;
  maxMarks: number;
  sourceReference: string;
}) {
  return (
    <div className="flex min-w-0 flex-col break-words rounded-lg border border-surface-700 bg-surface-950 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider ${badgeClass}`}
        >
          {label}
        </span>
        <span className="font-mono text-[11px] text-ink-muted">
          {type.toUpperCase()} • {maxMarks} {maxMarks === 1 ? "mark" : "marks"}
        </span>
      </div>

      <p className="mt-3 text-sm font-medium leading-relaxed text-ink-primary">
        {prompt}
      </p>

      {options.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-ink-secondary">
          {options.map((opt, idx) => (
            <li
              key={`${idx}-${opt}`}
              className="rounded border border-surface-800 bg-surface-900 px-2.5 py-1.5"
            >
              {opt}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 rounded-md border border-surface-800 bg-surface-900 p-2.5">
        <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
          Model Answer
        </p>
        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">
          {modelAnswer}
        </p>
      </div>

      {sourceReference && (
        <p className="mt-2 font-mono text-[11px] text-ink-muted">
          Ref: {sourceReference}
        </p>
      )}
    </div>
  );
}

export function TriageQueue({
  counts,
  outdated,
  duplicates,
  unverified,
  onRefresh,
}: TriageQueueProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("outdated");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);

  async function runAction(
    questionId: string,
    payload: Record<string, unknown>,
  ) {
    setBusyId(questionId);
    setError(null);
    try {
      const response = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, ...payload }),
      });

      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(body.error ?? "Triage action failed.");
      } else {
        setEditDraft(null);
        await onRefresh();
      }
    } catch {
      setError("Network error while performing triage action.");
    } finally {
      setBusyId(null);
    }
  }

  function openEditor(
    questionId: string,
    mode: "update" | "merge",
    source: {
      type: QuestionType;
      prompt: string;
      options: string[];
      model_answer: string;
      max_marks: number;
      source_reference: string;
    },
  ) {
    setEditDraft({
      questionId,
      mode,
      type: source.type,
      prompt: source.prompt,
      optionsText: source.options.join("\n"),
      model_answer: source.model_answer,
      max_marks: source.max_marks,
      source_reference: source.source_reference,
    });
  }

  function renderInlineEditor(draft: EditDraft) {
    const isBusy = busyId === draft.questionId;
    const parsedOptions =
      draft.type === "mcq"
        ? draft.optionsText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean)
        : null;

    return (
      <div className="mt-4 rounded-xl border border-signal/40 bg-surface-950 p-4">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-signal">
          {draft.mode === "merge"
            ? "Merge Into Existing Question (Preserves FSRS History)"
            : "Edit & Verify Question"}
        </p>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] text-ink-muted">
              Type
            </label>
            <select
              value={draft.type}
              onChange={(e) =>
                setEditDraft({
                  ...draft,
                  type: e.target.value as QuestionType,
                })
              }
              className="w-full rounded-lg border border-surface-700 bg-surface-900 px-3 py-2 text-xs text-ink-primary"
            >
              <option value="mcq">mcq</option>
              <option value="fill_gap">fill_gap</option>
              <option value="short_answer">short_answer</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-ink-muted">
              Max Marks
            </label>
            <input
              type="number"
              min={1}
              value={draft.max_marks}
              onChange={(e) =>
                setEditDraft({
                  ...draft,
                  max_marks: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-full rounded-lg border border-surface-700 bg-surface-900 px-3 py-2 text-xs text-ink-primary"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-ink-muted">
              Source Reference
            </label>
            <input
              type="text"
              value={draft.source_reference}
              onChange={(e) =>
                setEditDraft({ ...draft, source_reference: e.target.value })
              }
              className="w-full rounded-lg border border-surface-700 bg-surface-900 px-3 py-2 text-xs text-ink-primary"
            />
          </div>
        </div>

        <div className="mt-3">
          <label className="mb-1 block text-[11px] text-ink-muted">
            Prompt
          </label>
          <textarea
            rows={3}
            value={draft.prompt}
            onChange={(e) =>
              setEditDraft({ ...draft, prompt: e.target.value })
            }
            className="w-full rounded-lg border border-surface-700 bg-surface-900 p-3 text-xs text-ink-primary"
          />
        </div>

        {draft.type === "mcq" && (
          <div className="mt-3">
            <label className="mb-1 block text-[11px] text-ink-muted">
              Options (one per line)
            </label>
            <textarea
              rows={4}
              value={draft.optionsText}
              onChange={(e) =>
                setEditDraft({ ...draft, optionsText: e.target.value })
              }
              className="w-full rounded-lg border border-surface-700 bg-surface-900 p-3 text-xs text-ink-primary"
            />
          </div>
        )}

        <div className="mt-3">
          <label className="mb-1 block text-[11px] text-ink-muted">
            Model Answer
          </label>
          <textarea
            rows={3}
            value={draft.model_answer}
            onChange={(e) =>
              setEditDraft({ ...draft, model_answer: e.target.value })
            }
            className="w-full rounded-lg border border-surface-700 bg-surface-900 p-3 text-xs text-ink-primary"
          />
        </div>

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setEditDraft(null)}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-surface-700 bg-surface-850 px-3 py-2.5 text-sm font-medium text-ink-secondary hover:text-ink-primary sm:min-h-0 sm:w-auto sm:py-1.5 sm:text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              const updates = {
                type: draft.type,
                prompt: draft.prompt,
                options: parsedOptions,
                model_answer: draft.model_answer,
                max_marks: draft.max_marks,
                source_reference: draft.source_reference,
              };
              if (draft.mode === "merge") {
                void runAction(draft.questionId, {
                  action: "resolve_duplicate",
                  resolution: "merge",
                  updates,
                });
              } else {
                void runAction(draft.questionId, {
                  action: "update_question",
                  verify: true,
                  updates,
                });
              }
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-verified px-3.5 py-2.5 text-sm font-semibold text-surface-950 hover:opacity-90 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-1.5 sm:text-xs"
          >
            {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>
              {draft.mode === "merge"
                ? "Save Merged & Archive Duplicate"
                : "Save & Verify"}
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-surface-700 bg-surface-900 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-surface-700 pb-4">
        <div>
          <h2 className="text-base font-semibold text-ink-primary">
            Triage Review Queue
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Resolve outdated questions, semantic duplicates, and unverified
            items before they enter your active FSRS deck.
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs">
          <span className="rounded-md border border-emerald-verified/40 bg-emerald-verified/10 px-2.5 py-1 text-emerald-verified">
            {counts.verified} verified
          </span>
          <span className="rounded-md border border-surface-700 bg-surface-950 px-2.5 py-1 text-ink-muted">
            {counts.archived} archived
          </span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("outdated")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors sm:gap-2 sm:px-3.5 ${
            activeTab === "outdated"
              ? "border-signal bg-signal-muted/40 text-ink-primary"
              : "border-surface-700 bg-surface-950 text-ink-secondary hover:text-ink-primary"
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-signal" />
          <span className="truncate">Outdated</span>
          <span className="rounded bg-surface-850 px-1.5 py-0.5 font-mono text-[11px]">
            {counts.outdated}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("duplicate_review")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors sm:gap-2 sm:px-3.5 ${
            activeTab === "duplicate_review"
              ? "border-amber-alert bg-amber-alert/15 text-ink-primary"
              : "border-surface-700 bg-surface-950 text-ink-secondary hover:text-ink-primary"
          }`}
        >
          <CopyCheck className="h-3.5 w-3.5 shrink-0 text-amber-alert" />
          <span className="truncate">Duplicates</span>
          <span className="rounded bg-surface-850 px-1.5 py-0.5 font-mono text-[11px]">
            {counts.duplicate_review}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("unverified")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors sm:gap-2 sm:px-3.5 ${
            activeTab === "unverified"
              ? "border-ink-secondary bg-surface-800 text-ink-primary"
              : "border-surface-700 bg-surface-950 text-ink-secondary hover:text-ink-primary"
          }`}
        >
          <HelpCircle className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
          <span className="truncate">Unverified</span>
          <span className="rounded bg-surface-850 px-1.5 py-0.5 font-mono text-[11px]">
            {counts.unverified}
          </span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-signal/50 bg-signal-muted/40 p-3 text-xs text-ink-primary"
        >
          {error}
        </div>
      )}

      <div className="mt-5 space-y-4">
        {activeTab === "outdated" &&
          (outdated.length === 0 ? (
            <div className="rounded-xl border border-surface-700 bg-surface-950 p-8 text-center text-xs text-ink-secondary">
              No outdated questions awaiting rewrite review.
            </div>
          ) : (
            outdated.map((item) => {
              const rw = item.suggested_rewrite as SuggestedRewrite | null;
              const citations = asCitationsArray(item.fact_check_citations);
              const isBusy = busyId === item.id;

              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-surface-700 bg-surface-900/60 p-3.5 sm:p-5"
                >
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <QuestionSnapshot
                      label="Original Question"
                      badgeClass="bg-signal-muted/60 text-signal"
                      type={item.type}
                      prompt={item.prompt}
                      options={asOptionsArray(item.options)}
                      modelAnswer={item.model_answer}
                      maxMarks={item.max_marks}
                      sourceReference={item.source_reference}
                    />

                    {rw ? (
                      <QuestionSnapshot
                        label="AI-Suggested Rewrite"
                        badgeClass="bg-emerald-verified/15 text-emerald-verified"
                        type={item.type}
                        prompt={rw.prompt}
                        options={rw.options ?? []}
                        modelAnswer={rw.model_answer}
                        maxMarks={rw.max_marks}
                        sourceReference={rw.source_reference}
                      />
                    ) : (
                      <div className="flex items-center justify-center rounded-lg border border-dashed border-surface-700 bg-surface-950 p-4 text-xs text-ink-muted">
                        No automated rewrite attached — use Edit to update
                        manually.
                      </div>
                    )}
                  </div>

                  <div className="mt-4 rounded-lg border border-surface-700 bg-surface-950 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-alert">
                      <BookOpenCheck className="h-4 w-4" />
                      <span>Fact-Check Notes & Cited Doctrine Snippet</span>
                    </div>
                    {item.fact_check_notes && (
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                        {item.fact_check_notes}
                      </p>
                    )}
                    {citations.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {citations.map((cit, idx) => (
                          <div
                            key={`${cit.chunk_id}-${idx}`}
                            className="rounded border border-surface-800 bg-surface-900 p-3 text-xs"
                          >
                            <p className="font-mono text-[11px] text-emerald-verified">
                              {cit.doc_category} • {cit.doc_title} (p.{" "}
                              {cit.page_number}) •{" "}
                              {(cit.similarity * 100).toFixed(0)}% match
                            </p>
                            <p className="mt-1 leading-relaxed text-ink-secondary">
                              {cit.excerpt}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(item.id, { action: "archive" })
                      }
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-surface-700 bg-surface-850 px-3 py-2.5 text-sm font-medium text-ink-secondary hover:text-ink-primary disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2 sm:text-xs"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>Archive</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        openEditor(item.id, "update", {
                          type: item.type,
                          prompt: rw?.prompt ?? item.prompt,
                          options: rw?.options ?? asOptionsArray(item.options),
                          model_answer: rw?.model_answer ?? item.model_answer,
                          max_marks: rw?.max_marks ?? item.max_marks,
                          source_reference:
                            rw?.source_reference ?? item.source_reference,
                        })
                      }
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-surface-700 bg-surface-850 px-3 py-2.5 text-sm font-medium text-ink-primary hover:bg-surface-800 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2 sm:text-xs"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    {rw && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void runAction(item.id, { action: "accept_rewrite" })
                        }
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-verified px-4 py-2.5 text-sm font-semibold text-surface-950 hover:opacity-90 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2 sm:text-xs"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>Accept Rewrite</span>
                      </button>
                    )}
                  </div>

                  {editDraft?.questionId === item.id &&
                    renderInlineEditor(editDraft)}
                </article>
              );
            })
          ))}

        {activeTab === "duplicate_review" &&
          (duplicates.length === 0 ? (
            <div className="rounded-xl border border-surface-700 bg-surface-950 p-8 text-center text-xs text-ink-secondary">
              No duplicate candidates flagged (&gt; 88% cosine similarity).
            </div>
          ) : (
            duplicates.map((item) => {
              const existing = item.matched_question;
              const isBusy = busyId === item.id;
              const simPct = item.duplicate_similarity
                ? `${(item.duplicate_similarity * 100).toFixed(1)}%`
                : "> 88%";

              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-surface-700 bg-surface-900/60 p-3.5 sm:p-5"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-amber-alert/15 px-2.5 py-1 font-mono text-xs font-semibold text-amber-alert">
                      Cosine Similarity: {simPct}
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted">
                      Incoming ID: {item.id.slice(0, 8)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {existing ? (
                      <QuestionSnapshot
                        label={`Existing (${existing.status})`}
                        badgeClass="bg-surface-800 text-ink-primary"
                        type={existing.type}
                        prompt={existing.prompt}
                        options={asOptionsArray(existing.options)}
                        modelAnswer={existing.model_answer}
                        maxMarks={existing.max_marks}
                        sourceReference={existing.source_reference}
                      />
                    ) : (
                      <div className="flex items-center justify-center rounded-lg border border-dashed border-surface-700 bg-surface-950 p-4 text-xs text-ink-muted">
                        Linked existing question was deleted.
                      </div>
                    )}

                    <QuestionSnapshot
                      label="Incoming Candidate"
                      badgeClass="bg-amber-alert/20 text-amber-alert"
                      type={item.type}
                      prompt={item.prompt}
                      options={asOptionsArray(item.options)}
                      modelAnswer={item.model_answer}
                      maxMarks={item.max_marks}
                      sourceReference={item.source_reference}
                    />
                  </div>

                  <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(item.id, {
                          action: "resolve_duplicate",
                          resolution: "keep_existing",
                        })
                      }
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-surface-700 bg-surface-850 px-3 py-2.5 text-sm font-medium text-ink-primary hover:bg-surface-800 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2 sm:text-xs"
                    >
                      Keep Existing
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(item.id, {
                          action: "resolve_duplicate",
                          resolution: "keep_incoming",
                        })
                      }
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-surface-700 bg-surface-850 px-3 py-2.5 text-sm font-medium text-ink-primary hover:bg-surface-800 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2 sm:text-xs"
                    >
                      Keep Incoming & Fact-Check
                    </button>
                    {existing && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          openEditor(item.id, "merge", {
                            type: existing.type,
                            prompt: existing.prompt,
                            options: asOptionsArray(existing.options),
                            model_answer: existing.model_answer,
                            max_marks: Math.max(
                              existing.max_marks,
                              item.max_marks,
                            ),
                            source_reference:
                              existing.source_reference ||
                              item.source_reference,
                          })
                        }
                        className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-amber-alert px-3.5 py-2.5 text-sm font-semibold text-surface-950 hover:opacity-90 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2 sm:text-xs"
                      >
                        Merge / Keep Best
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(item.id, {
                          action: "resolve_duplicate",
                          resolution: "keep_both",
                        })
                      }
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-signal px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-signal-hover disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2 sm:text-xs"
                    >
                      {isBusy ? "Checking..." : "Keep Both"}
                    </button>
                  </div>

                  {editDraft?.questionId === item.id &&
                    renderInlineEditor(editDraft)}
                </article>
              );
            })
          ))}

        {activeTab === "unverified" &&
          (unverified.length === 0 ? (
            <div className="rounded-xl border border-surface-700 bg-surface-950 p-8 text-center text-xs text-ink-secondary">
              No unverified questions in queue.
            </div>
          ) : (
            unverified.map((item) => {
              const isBusy = busyId === item.id;
              const citations = asCitationsArray(item.fact_check_citations);
              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-surface-700 bg-surface-900/60 p-3.5 sm:p-5"
                >
                  <QuestionSnapshot
                    label="Unverified"
                    badgeClass="bg-surface-800 text-ink-secondary"
                    type={item.type}
                    prompt={item.prompt}
                    options={asOptionsArray(item.options)}
                    modelAnswer={item.model_answer}
                    maxMarks={item.max_marks}
                    sourceReference={item.source_reference}
                  />

                  {item.fact_check_notes && (
                    <p className="mt-3 rounded-lg border border-surface-800 bg-surface-950 px-3 py-2 text-xs text-ink-secondary">
                      {item.fact_check_notes}
                    </p>
                  )}

                  {citations.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {citations.map((cit, idx) => (
                        <div
                          key={`${cit.chunk_id}-${idx}`}
                          className="rounded-lg border border-surface-800 bg-surface-950 p-3 text-xs"
                        >
                          <p className="font-mono text-[11px] text-emerald-verified">
                            {cit.doc_category} • {cit.doc_title} (p.{" "}
                            {cit.page_number})
                          </p>
                          <p className="mt-1 leading-relaxed text-ink-secondary">
                            {cit.excerpt}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(item.id, { action: "archive" })
                      }
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-surface-700 bg-surface-850 px-3 py-2.5 text-sm font-medium text-ink-secondary hover:text-ink-primary disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2 sm:text-xs"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>Archive</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(item.id, { action: "recheck" })
                      }
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-surface-700 bg-surface-850 px-3 py-2.5 text-sm font-medium text-ink-primary hover:bg-surface-800 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2 sm:text-xs"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isBusy ? "animate-spin" : ""}`}
                      />
                      <span>Re-run Fact Check</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        openEditor(item.id, "update", {
                          type: item.type,
                          prompt: item.prompt,
                          options: asOptionsArray(item.options),
                          model_answer: item.model_answer,
                          max_marks: item.max_marks,
                          source_reference: item.source_reference,
                        })
                      }
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-surface-700 bg-surface-850 px-3 py-2.5 text-sm font-medium text-ink-primary hover:bg-surface-800 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2 sm:text-xs"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit & Verify</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(item.id, {
                          action: "update_question",
                          verify: true,
                          updates: {},
                        })
                      }
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-verified px-3.5 py-2.5 text-sm font-semibold text-surface-950 hover:opacity-90 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2 sm:text-xs"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Verify As-Is</span>
                    </button>
                  </div>

                  {editDraft?.questionId === item.id &&
                    renderInlineEditor(editDraft)}
                </article>
              );
            })
          ))}
      </div>
    </section>
  );
}
