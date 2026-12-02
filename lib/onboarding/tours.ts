// Product tour registry. Each tour runs on one page and points at elements
// marked with `data-tour="<anchor>"`. Copy lives in i18n under
// `tours.<id>.<key>.{title,body}`. Pure (no React), tested in tests/tours.test.ts.

import type { TourId } from "@/convex/lib/onboarding";
import { hasRole, type Role } from "@/convex/lib/roles";

export type { TourId };
export { TOUR_IDS } from "@/convex/lib/onboarding";

/** The i18n step key: `s1`, `s2`, ... */
export type TourStepKey = "s1" | "s2" | "s3" | "s4" | "s5";

export type TourStep = {
  /** Value of the target's `data-tour` attribute. */
  anchor: string;
  key: TourStepKey;
};

export type TourDef = {
  id: TourId;
  /** Pathname the tour belongs to (exact match, trailing slash ignored). */
  route: string;
  /** Lowest role the tour auto-starts for. */
  minRole: Role;
  steps: TourStep[];
};

const ADMIN = "/dashboard/admin";

export const TOURS: Record<TourId, TourDef> = {
  pulse: {
    id: "pulse",
    route: ADMIN,
    minRole: "viewer",
    steps: [
      { anchor: "pulse.stats", key: "s1" },
      { anchor: "pulse.upnext", key: "s2" },
      { anchor: "pulse.attention", key: "s3" },
      { anchor: "pulse.copilot", key: "s4" },
      { anchor: "nav.ideas", key: "s5" },
    ],
  },
  ideas: {
    id: "ideas",
    route: `${ADMIN}/ideas`,
    minRole: "viewer",
    steps: [
      { anchor: "ideas.column", key: "s1" },
      { anchor: "ideas.new", key: "s2" },
      { anchor: "ideas.card", key: "s3" },
      { anchor: "nav.studio", key: "s4" },
    ],
  },
  studio: {
    id: "studio",
    route: `${ADMIN}/studio`,
    minRole: "editor",
    steps: [
      { anchor: "studio.drafts", key: "s1" },
      { anchor: "studio.new", key: "s2" },
      { anchor: "studio.editor", key: "s3" },
      { anchor: "studio.publish", key: "s4" },
      { anchor: "studio.save", key: "s5" },
    ],
  },
  calendar: {
    id: "calendar",
    route: `${ADMIN}/calendar`,
    minRole: "viewer",
    steps: [
      { anchor: "calendar.month", key: "s1" },
      { anchor: "calendar.views", key: "s2" },
      { anchor: "calendar.filters", key: "s3" },
      { anchor: "calendar.grid", key: "s4" },
    ],
  },
  // Social accounts live in Settings (/dashboard/admin/accounts redirects there).
  accounts: {
    id: "accounts",
    route: `${ADMIN}/account/social`,
    minRole: "viewer",
    steps: [
      { anchor: "accounts.guide", key: "s1" },
      { anchor: "accounts.add", key: "s2" },
      { anchor: "accounts.card", key: "s3" },
      { anchor: "accounts.actions", key: "s4" },
    ],
  },
};

/** A pathname without its query, hash or trailing slash. */
export function normalizePath(path: string): string {
  const bare = path.split(/[?#]/)[0] ?? "";
  return bare.replace(/\/+$/, "") || "/";
}

/** The tour that belongs to `pathname`, if any. */
export function tourForPath(pathname: string): TourDef | null {
  const path = normalizePath(pathname);
  return Object.values(TOURS).find((tour) => tour.route === path) ?? null;
}

/** The selector for a step's target element. */
export function anchorSelector(anchor: string): string {
  return `[data-tour="${anchor}"]`;
}

/** Steps that point into the sidebar, which is a closed sheet on mobile. */
export function isSidebarAnchor(anchor: string): boolean {
  return anchor.startsWith("nav.");
}

/**
 * Whether the page itself has rendered something the tour can point at (a
 * non-sidebar target). Without one, a tour would be a lone sidebar step, so it
 * does not start.
 */
export function hasPageAnchor(steps: readonly TourStep[], hasAnchor: (anchor: string) => boolean): boolean {
  return steps.some((step) => !isSidebarAnchor(step.anchor) && hasAnchor(step.anchor));
}

/**
 * The steps that can run now: sidebar steps are dropped on mobile, and a step
 * whose target is not on the page (role, empty data, other view) is skipped.
 */
export function runnableSteps(
  steps: readonly TourStep[],
  { isMobile, hasAnchor }: { isMobile: boolean; hasAnchor: (anchor: string) => boolean },
): TourStep[] {
  return steps.filter((step) => !(isMobile && isSidebarAnchor(step.anchor)) && hasAnchor(step.anchor));
}

/**
 * The tour to start automatically on `pathname`: the page's tour, when the
 * user's role reaches it and they have neither finished nor skipped it.
 */
export function pickAutoStartTour(input: {
  pathname: string;
  role: Role;
  toursDone: readonly string[];
  toursSkipped: readonly string[];
}): TourId | null {
  const tour = tourForPath(input.pathname);
  if (!tour) return null;
  if (!hasRole(input.role, tour.minRole)) return null;
  if (input.toursDone.includes(tour.id) || input.toursSkipped.includes(tour.id)) return null;
  return tour.id;
}
