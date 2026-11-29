"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Send,
  X,
} from "lucide-react";
import type { FeedbackType } from "@/types/database";

export interface OpenFeedbackOptions {
  type?: FeedbackType;
  questionId?: string | null;
  questionPrompt?: string | null;
}

interface FeedbackContextValue {
  openFeedback: (options?: OpenFeedbackOptions) => void;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function useFeedbackModal(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error("useFeedbackModal must be used inside FeedbackProvider.");
  }
  return ctx;
}

const CATEGORY_OPTIONS: Array<{ value: FeedbackType; label: string }> = [
  { value: "question_issue", label: "Question / Doctrine Issue" },
  { value: "bug", label: "App Bug" },
  { value: "feature_request", label: "Feature Request" },
  { value: "other", label: "Other" },
];

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [type, setType] = useState<FeedbackType>("feature_request");
  const [questionId, setQuestionId] = useState<string | null>(null);
  const [questionPrompt, setQuestionPrompt] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);

  const openFeedback = useCallback((options?: OpenFeedbackOptions) => {
    setType(
      options?.type ??
        (options?.questionId ? "question_issue" : "feature_request"),
    );
    setQuestionId(options?.questionId ?? null);
    setQuestionPrompt(options?.questionPrompt ?? null);
    setMessage("");
    setError(null);
    setSuccessNote(null);
    setIsOpen(true);
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmed = message.trim();
    if (trimmed.length < 3) {
      setError("Please enter at least a brief message.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccessNote(null);

    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          questionId,
          message: trimmed,
        }),
      });

      const payload = (await response.json()) as {
        emailSent?: boolean;
        warning?: string;
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error ?? "Failed to submit feedback.");
      } else {
        setSuccessNote(
          payload.warning
            ? payload.warning
            : payload.emailSent
              ? "Submitted and emailed to the vault administrator."
              : "Feedback saved.",
        );
        setMessage("");
      }
    } catch {
      setError("Network error while submitting feedback.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <FeedbackContext.Provider value={{ openFeedback }}>
      {children}

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedback-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-xl border border-surface-700 bg-surface-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-surface-700 pb-3">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="h-4 w-4 text-signal" />
                <h2
                  id="feedback-modal-title"
                  className="text-sm font-semibold text-ink-primary"
                >
                  Feedback & Requests
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close feedback modal"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface-850 hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="feedback-category"
                  className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-ink-secondary"
                >
                  Category
                </label>
                <select
                  id="feedback-category"
                  value={type}
                  disabled={isSubmitting}
                  onChange={(e) => setType(e.target.value as FeedbackType)}
                  className="w-full rounded-lg border border-surface-700 bg-surface-950 px-3 py-2 text-xs font-medium text-ink-primary focus:border-signal focus:outline-none"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {questionId && (
                <div className="rounded-lg border border-amber-alert/40 bg-amber-alert/10 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-amber-alert">
                      Linked Question: {questionId.slice(0, 8)}…
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuestionId(null);
                        setQuestionPrompt(null);
                      }}
                      className="text-[11px] text-ink-muted hover:text-ink-primary"
                    >
                      Unlink
                    </button>
                  </div>
                  {questionPrompt && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-ink-secondary">
                      {questionPrompt}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="feedback-message"
                  className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-ink-secondary"
                >
                  Details
                </label>
                <textarea
                  id="feedback-message"
                  rows={4}
                  required
                  disabled={isSubmitting}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe the bug, outdated question wording, or feature request..."
                  className="w-full rounded-lg border border-surface-700 bg-surface-950 p-3 text-xs leading-relaxed text-ink-primary placeholder:text-ink-muted focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-signal/50 bg-signal-muted/40 p-3 text-xs text-ink-primary"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
                  <span>{error}</span>
                </div>
              )}

              {successNote && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-verified/40 bg-emerald-verified/10 p-3 text-xs text-emerald-verified">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{successNote}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="rounded-lg border border-surface-700 bg-surface-850 px-3.5 py-2 text-xs font-medium text-ink-secondary hover:text-ink-primary"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-signal px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-signal-hover disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Send Feedback</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}
