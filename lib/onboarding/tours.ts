// Product tour registry. Each tour runs on one page and points at elements
// marked with `data-tour="<anchor>"`. Copy lives in i18n under
// `tours.<id>.<key>.{title,body}`. Pure (no React), tested in tests/tours.test.ts.

import type { TourId } from "@/convex/lib/onboarding";
import type { Role } from "@/convex/lib/roles";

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
  /** Pathname the tour belongs to (exact match after trimming a trailing slash). */
  route: string;
  /** Lowest role that sees the page the tour explains. */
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
      { anchor: "pulse.header", key: "s1" },
      { anchor: "pulse.stats", key: "s2" },
      { anchor: "pulse.upcoming", key: "s3" },
      { anchor: "nav.ideas", key: "s4" },
    ],
  },
  ideas: {
    id: "ideas",
    route: `${ADMIN}/ideas`,
    minRole: "viewer",
    steps: [
      { anchor: "ideas.new", key: "s1" },
      { anchor: "ideas.filters", key: "s2" },
      { anchor: "ideas.list", key: "s3" },
    ],
  },
  studio: {
    id: "studio",
    route: `${ADMIN}/studio`,
    minRole: "editor",
    steps: [
      { anchor: "studio.list", key: "s1" },
      { anchor: "studio.editor", key: "s2" },
      { anchor: "studio.publish", key: "s3" },
    ],
  },
  calendar: {
    id: "calendar",
    route: `${ADMIN}/calendar`,
    minRole: "viewer",
    steps: [
      { anchor: "calendar.nav", key: "s1" },
      { anchor: "calendar.grid", key: "s2" },
      { anchor: "calendar.views", key: "s3" },
    ],
  },
  accounts: {
    id: "accounts",
    route: `${ADMIN}/account/social`,
    minRole: "viewer",
    steps: [
      { anchor: "accounts.connect", key: "s1" },
      { anchor: "accounts.list", key: "s2" },
      { anchor: "accounts.sync", key: "s3" },
    ],
  },
};
