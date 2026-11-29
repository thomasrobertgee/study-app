"use client";

import { useActionState, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import {
  signIn,
  signUp,
  type AuthActionState,
} from "@/app/login/actions";

interface LoginFormProps {
  nextPath: string;
  initialError?: string | null;
  configMissing: boolean;
}

const initialState: AuthActionState = { error: null, notice: null };

export function LoginForm({
  nextPath,
  initialError,
  configMissing,
}: LoginFormProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");

  const [signInState, signInAction, isSignInPending] = useActionState(
    signIn,
    initialState,
  );
  const [signUpState, signUpAction, isSignUpPending] = useActionState(
    signUp,
    initialState,
  );

  const isPending = mode === "signin" ? isSignInPending : isSignUpPending;
  const activeState = mode === "signin" ? signInState : signUpState;
  const errorMessage = activeState.error ?? (mode === "signin" ? initialError : null);
  const noticeMessage = activeState.notice ?? null;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 rounded-lg border border-surface-700 bg-surface-950 p-1">
        <button
          type="button"
          onClick={() => setMode("signin")}
          className={`rounded-md py-2 text-xs font-semibold transition-colors ${
            mode === "signin"
              ? "bg-surface-800 text-ink-primary"
              : "text-ink-muted hover:text-ink-secondary"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => setMode("signup")}
          className={`rounded-md py-2 text-xs font-semibold transition-colors ${
            mode === "signup"
              ? "bg-surface-800 text-ink-primary"
              : "text-ink-muted hover:text-ink-secondary"
          }`}
        >
          Sign Up (Invite)
        </button>
      </div>

      <form
        action={mode === "signin" ? signInAction : signUpAction}
        className="space-y-4"
      >
        <input type="hidden" name="next" value={nextPath} />

        {configMissing && (
          <div className="rounded-lg border border-amber-alert/40 bg-amber-alert/10 p-3.5 text-xs leading-relaxed text-ink-primary">
            <p className="font-semibold text-amber-alert">
              Supabase configuration missing
            </p>
            <p className="mt-1 text-ink-secondary">
              Copy{" "}
              <code className="font-mono text-ink-primary">
                .env.local.example
              </code>{" "}
              to <code className="font-mono text-ink-primary">.env.local</code>{" "}
              and configure your Supabase and Gemini keys.
            </p>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-signal/50 bg-signal-muted/40 p-3 text-xs text-ink-primary"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
            <span>{errorMessage}</span>
          </div>
        )}

        {noticeMessage && (
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-verified/40 bg-emerald-verified/10 p-3 text-xs text-emerald-verified">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{noticeMessage}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
          >
            Account Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            disabled={configMissing || isPending}
            placeholder="colleague@frv.vic.gov.au"
            className="w-full rounded-lg border border-surface-700 bg-surface-950 px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
          >
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={
              mode === "signin" ? "current-password" : "new-password"
            }
            minLength={mode === "signup" ? 8 : undefined}
            required
            disabled={configMissing || isPending}
            placeholder="••••••••••••"
            className="w-full rounded-lg border border-surface-700 bg-surface-950 px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal disabled:opacity-50"
          />
        </div>

        {mode === "signup" && (
          <div>
            <label
              htmlFor="inviteCode"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-amber-alert"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Colleague Invite Code</span>
            </label>
            <input
              id="inviteCode"
              name="inviteCode"
              type="password"
              required
              disabled={configMissing || isPending}
              placeholder="Enter invite code"
              className="w-full rounded-lg border border-surface-700 bg-surface-950 px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-amber-alert focus:outline-none focus:ring-1 focus:ring-amber-alert disabled:opacity-50"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={configMissing || isPending}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-signal px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {mode === "signin" ? (
            <>
              <Lock className="h-4 w-4" />
              <span>{isPending ? "Signing In..." : "Unlock Study Vault"}</span>
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" />
              <span>
                {isPending ? "Creating Account..." : "Create Colleague Account"}
              </span>
            </>
          )}
        </button>

        <div className="flex items-center justify-center gap-2 pt-1 text-xs text-ink-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-verified" />
          <span>
            {mode === "signin"
              ? "Personal FSRS progress & analytics per account"
              : "Invite-only registration • Individual FSRS deck"}
          </span>
        </div>
      </form>
    </div>
  );
}
