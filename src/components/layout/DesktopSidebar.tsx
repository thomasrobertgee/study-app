"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flame, LogOut, MessageSquarePlus } from "lucide-react";
import { signOut } from "@/app/login/actions";
import { useFeedbackModal } from "@/components/feedback/FeedbackProvider";
import { DESKTOP_NAV_ITEMS, isNavActive } from "@/components/layout/nav-items";

interface DesktopSidebarProps {
  userEmail: string;
  isAdmin: boolean;
}

export function DesktopSidebar({ userEmail, isAdmin }: DesktopSidebarProps) {
  const pathname = usePathname();
  const { openFeedback } = useFeedbackModal();

  const visibleNavItems = DESKTOP_NAV_ITEMS.filter(
    (item) => !item.adminOnly || isAdmin,
  );

  return (
    <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-surface-700 md:bg-surface-900">
      <div className="flex h-16 items-center gap-3 border-b border-surface-700 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-signal/40 bg-signal-muted/40 text-signal">
          <Flame className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
            FRV SO Stage 1
          </p>
          <p className="truncate text-sm font-semibold text-ink-primary">
            Study Vault
          </p>
        </div>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 space-y-1 p-3">
        {visibleNavItems.map((item) => {
          const active = isNavActive(pathname, item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg border-l-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "border-signal bg-surface-800 text-ink-primary"
                  : "border-transparent text-ink-secondary hover:bg-surface-850 hover:text-ink-primary"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? "text-signal" : "text-ink-muted"
                }`}
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-surface-700 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate font-mono text-xs text-ink-muted" title={userEmail}>
            {userEmail}
          </p>
          {isAdmin && (
            <span className="shrink-0 rounded border border-signal/40 bg-signal-muted/40 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-signal">
              ADMIN
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => openFeedback({ type: "feature_request" })}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-surface-700 bg-surface-950 px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-850 hover:text-ink-primary"
        >
          <MessageSquarePlus className="h-3.5 w-3.5 text-signal" />
          <span>Feedback / Request</span>
        </button>

        <form action={signOut} className="mt-2">
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-surface-700 bg-surface-850 px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-800 hover:text-ink-primary"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </form>
      </div>
    </aside>
  );
}
