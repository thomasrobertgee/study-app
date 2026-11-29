import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  ClipboardCheck,
  DatabaseZap,
  LayoutDashboard,
  Search,
  Zap,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

export const DESKTOP_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Study",
    href: "/study",
    icon: BookOpen,
  },
  {
    label: "Exam Sim",
    href: "/exam",
    icon: ClipboardCheck,
  },
  {
    label: "Doctrine Search",
    href: "/search",
    icon: Search,
  },
  {
    label: "Triage",
    href: "/triage",
    icon: DatabaseZap,
    adminOnly: true,
  },
];

export const MOBILE_TAB_ITEMS: NavItem[] = [
  {
    label: "Study",
    href: "/study",
    icon: BookOpen,
  },
  {
    label: "Sprint",
    href: "/sprint",
    icon: Zap,
  },
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Search",
    href: "/search",
    icon: Search,
  },
  {
    label: "Triage",
    href: "/triage",
    icon: DatabaseZap,
    adminOnly: true,
  },
];

const ROUTE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: "/dashboard", title: "Dashboard" },
  { prefix: "/study", title: "Study Queue" },
  { prefix: "/sprint", title: "Mobile Sprint" },
  { prefix: "/exam", title: "Exam Simulator" },
  { prefix: "/exam-sim", title: "Exam Simulator" },
  { prefix: "/search", title: "Doctrine Search" },
  { prefix: "/triage", title: "Question Triage" },
  { prefix: "/ingestion", title: "Question Triage" },
];

export function isNavActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function getRouteTitle(pathname: string): string {
  const match = ROUTE_TITLES.find((route) =>
    pathname === route.prefix || pathname.startsWith(`${route.prefix}/`),
  );
  return match?.title ?? "Dashboard";
}
