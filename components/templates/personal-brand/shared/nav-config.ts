// Cadence — nav config. Imported by layouts and slices needing the
// PUBLIC_BASE / ADMIN_BASE constants and the admin sidebar groups.

import {
  Bot,
  CalendarDays,
  Columns3,
  Images,
  Inbox,
  LayoutDashboard,
  Lightbulb,
  LineChart,
  PenSquare,
  Sparkles,
} from "lucide-react";
import type {
  AdminNavGroup,
  AdminNavItem,
  User,
} from "@/components/templates/_shared/types/common";
import type { State } from "./types";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { DEFAULT_SITE_CONFIG, TEMPLATE_SLUG } from "./site-config";
import { buildAdminPanelNav } from "@/components/templates/_shared/admin-panel/feature-blocks";
import { buildTemplatePaths } from "@/components/templates/_shared/config/template-paths";

const paths = buildTemplatePaths(TEMPLATE_SLUG);
export const PUBLIC_BASE = paths.publicBase;
export const DASHBOARD_BASE = paths.dashboardBase;
export const ADMIN_PANEL_BASE = paths.adminPanelBase;
export const WORKSPACE_BASE = paths.workspaceBase;
/** @deprecated use ADMIN_PANEL_BASE */
export const ADMIN_BASE = ADMIN_PANEL_BASE;

export const OWNER_USER: User = {
  name: DEFAULT_SITE_CONFIG.ownerName,
  role: DEFAULT_SITE_CONFIG.ownerRole,
  initials: DEFAULT_SITE_CONFIG.ownerInitials,
  email: DEFAULT_SITE_CONFIG.email,
};

/** A count read from its own query; `capped` when it stopped at the cap. */
export type NavCount = { count: number; capped: boolean };

/** Sidebar counts for tables the store does not load in full. */
export type NavBadges = { unread?: NavCount; openIdeas?: NavCount };

/**
 * Build admin primary nav with live counts from the store and the badge
 * queries. Pass the current state from useStore() inside the layout (sidebar
 * reads these reactively).
 */
export function buildAdminPrimaryNav(state: State, t: Dictionary, badges: NavBadges = {}): AdminNavItem[] {
  const l = t.shell.items;
  const inProduction = state.items.filter((i) => i.stage === "production").length;
  const scheduled = state.items.filter(
    (i) => i.stage === "scheduled" || i.stage === "publishing" || i.stage === "failed",
  ).length;
  return [
    { id: "pulse", label: l.pulse, href: ADMIN_BASE, icon: LayoutDashboard, count: null },
    {
      id: "ideas",
      label: l.ideas,
      href: `${ADMIN_BASE}/ideas`,
      icon: Lightbulb,
      count: badges.openIdeas?.count || null,
      countCapped: badges.openIdeas?.capped,
    },
    { id: "studio", label: l.studio, href: `${ADMIN_BASE}/studio`, icon: PenSquare, count: inProduction || null },
    { id: "pipeline", label: l.pipeline, href: `${ADMIN_BASE}/pipeline`, icon: Columns3, count: null },
    { id: "calendar", label: l.calendar, href: `${ADMIN_BASE}/calendar`, icon: CalendarDays, count: scheduled || null },
    { id: "gallery", label: l.gallery, href: `${ADMIN_BASE}/gallery`, icon: Images, count: null },
    { id: "analytics", label: l.analytics, href: `${ADMIN_BASE}/analytics`, icon: LineChart, count: null },
    {
      id: "inbox",
      label: l.inbox,
      href: `${ADMIN_BASE}/inbox`,
      icon: Inbox,
      count: badges.unread?.count || null,
      countCapped: badges.unread?.capped,
    },
    { id: "brand", label: l.brand, href: `${ADMIN_BASE}/brand`, icon: Sparkles, count: null },
    { id: "copilot", label: l.copilot, href: `${ADMIN_BASE}/copilot`, icon: Bot, count: null },
  ];
}

/**
 * Grouped admin nav: Overview / Create / Audience / Brand / Admin Panel.
 * The Admin Panel group is for owners and admins only (`showAdminPanel`).
 */
export function buildAdminNav(
  state: State,
  t: Dictionary,
  { showAdminPanel, badges }: { showAdminPanel: boolean; badges?: NavBadges },
): AdminNavGroup[] {
  const flat = buildAdminPrimaryNav(state, t, badges);
  const g = t.shell.groups;
  const pick = (...ids: string[]) =>
    ids.map((id) => flat.find((i) => i.id === id)).filter(Boolean) as AdminNavItem[];

  const groups: AdminNavGroup[] = [
    { id: "overview", label: g.overview, homeAware: true, items: pick("pulse") },
    { id: "create", label: g.create, items: pick("ideas", "studio", "pipeline", "calendar", "gallery") },
    { id: "audience", label: g.audience, items: pick("analytics", "inbox") },
    { id: "brand", label: g.brand, items: pick("brand", "copilot") },
  ];
  if (showAdminPanel) {
    groups.push({ id: "admin-panel", label: g.adminPanel, items: buildAdminPanelNav(ADMIN_BASE, t) });
  }
  return groups;
}
