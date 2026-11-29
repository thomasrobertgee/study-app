import type { Metadata } from "next";
import { Flame } from "lucide-react";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { LoginForm } from "@/app/login/LoginForm";

export const metadata: Metadata = {
  title: "Sign In",
};

interface LoginPageProps {
  searchParams: Promise<{
    next?: string;
    error?: string;
    config?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const { configured } = getSupabaseConfig();
  const configMissing = !configured || params.config === "missing";

  const initialError =
    params.error === "unauthorized"
      ? "Access denied: this vault is restricted to the authorised personal account."
      : null;

  const nextPath =
    params.next && params.next.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : "/";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface-950 px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-surface-700 bg-surface-900 p-7 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-signal/40 bg-signal-muted/40 text-signal">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-ink-muted">
              FRV Station Officer
            </p>
            <h1 className="text-lg font-semibold tracking-tight text-ink-primary">
              Stage 1 Written Exam Vault
            </h1>
          </div>
        </div>

        <LoginForm
          nextPath={nextPath}
          initialError={initialError}
          configMissing={configMissing}
        />
      </div>
    </main>
  );
}
