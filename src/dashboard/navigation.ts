export type DashboardNavBadgeKey = "today" | "vault" | "platinums" | "cemetery";

export interface DashboardNavItem {
  href: "/" | "/cofre" | "/platinas" | "/cemiterio";
  label: string;
  icon: string;
  badgeKey: DashboardNavBadgeKey;
}

export const DASHBOARD_NAV_ITEMS: readonly DashboardNavItem[] = [
  { href: "/", label: "Hoje", icon: "🎮", badgeKey: "today" },
  { href: "/cofre", label: "Cofre & Vida", icon: "🏆", badgeKey: "vault" },
  { href: "/platinas", label: "Platinas", icon: "⚡", badgeKey: "platinums" },
  { href: "/cemiterio", label: "Cemitério", icon: "🪦", badgeKey: "cemetery" },
] as const;

function normalizePath(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "/") return "/";
  return trimmed.replace(/\/+$/, "") || "/";
}

export function isNavItemActive(pathname: string, href: string): boolean {
  const current = normalizePath(pathname);
  const target = normalizePath(href);
  if (target === "/") {
    return current === "/";
  }
  return current === target || current.startsWith(`${target}/`);
}
