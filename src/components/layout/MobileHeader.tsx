"use client";

import { usePathname } from "next/navigation";
import { Flame, LogOut, MessageSquarePlus } from "lucide-react";
import { signOut } from "@/app/login/actions";
import { useFeedbackModal } from "@/components/feedback/FeedbackProvider";
import { getRouteTitle } from "@/components/layout/nav-items";

export function MobileHeader() {
  const pathname = usePathname();
  const title = getRouteTitle(pathname);
  const { openFeedback } = useFeedbackModal();

  return (
    <header className="pt-safe sticky top-0 z-30 flex h-14 items-center justify-between border-b border-surface-700 bg-surface-900/95 px-4 backdrop-blur md:hidden">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-md border border-signal/40 bg-signal-muted/40 text-signal">
          <Flame className="h-4 w-4" />
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            FRV SO1
          </p>
          <h1 className="text-sm font-semibold leading-none text-ink-primary">
            {title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => openFeedback({ type: "feature_request" })}
          aria-label="Feedback and requests"
          title="Feedback / Request"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-surface-700 bg-surface-850 text-ink-secondary transition-colors hover:bg-surface-800 hover:text-ink-primary"
        >
          <MessageSquarePlus className="h-4 w-4 text-signal" />
        </button>

        <form action={signOut}>
          <button
            type="submit"
            aria-label="Sign out"
            title="Sign out"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-surface-700 bg-surface-850 text-ink-secondary transition-colors hover:bg-surface-800 hover:text-ink-primary"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </form>
      </div>
    </header>
  );
}
