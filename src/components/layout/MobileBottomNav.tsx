"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MOBILE_TAB_ITEMS, isNavActive } from "@/components/layout/nav-items";

interface MobileBottomNavProps {
  isAdmin: boolean;
}

export function MobileBottomNav({ isAdmin }: MobileBottomNavProps) {
  const pathname = usePathname();
  const visibleItems = MOBILE_TAB_ITEMS.filter(
    (item) => !item.adminOnly || isAdmin,
  );

  return (
    <nav
      aria-label="Mobile navigation"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-surface-700 bg-surface-900/95 backdrop-blur md:hidden"
    >
      <div
        className={`grid h-16 ${
          visibleItems.length === 5 ? "grid-cols-5" : "grid-cols-4"
        }`}
      >
        {visibleItems.map((item) => {
          const active = isNavActive(pathname, item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                active
                  ? "text-signal"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
