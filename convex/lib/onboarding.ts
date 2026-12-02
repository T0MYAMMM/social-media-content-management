// Onboarding checklist, tours and help articles. Pure (no Convex imports),
// tested in tests/onboarding.test.ts. convex/onboarding.ts reads the flags and
// the per-user progress row and calls these helpers.

import { hasRole, type Role } from "./roles";

// Server messages. Their wording is mapped to dictionary keys in
// lib/i18n/server-messages.ts, so change both together.
export const UNKNOWN_TOUR_MESSAGE = "That tour does not exist.";
export const UNKNOWN_ARTICLE_MESSAGE = "That help article does not exist.";

export const TOUR_IDS = ["pulse", "ideas", "studio", "calendar", "accounts"] as const;
export type TourId = (typeof TOUR_IDS)[number];

export const ARTICLE_IDS = [
  "getting-started",
  "roles-and-invites",
  "connect-accounts",
  "ideas-to-posts",
  "scheduling",
  "pipeline",
  "copilot",
  "analytics",
] as const;
export type ArticleId = (typeof ARTICLE_IDS)[number];

export const STEP_IDS = [
  "workspace",
  "brand",
  "account",
  "ai",
  "team",
  "idea",
  "draft",
  "scheduled",
  "tour",
  "tourIdeas",
  "tourStudio",
  "tourCalendar",
] as const;
export type StepId = (typeof STEP_IDS)[number];

/**
 * Personal steps: taking a page's tour. They are done from the member's own
 * progress (toursDone), not from workspace data, so an editor or viewer who
 * joins a busy workspace still has something to work through.
 */
export const STEP_TOURS: Partial<Record<StepId, TourId>> = {
  tour: "pulse",
  tourIdeas: "ideas",
  tourStudio: "studio",
  tourCalendar: "calendar",
};

/** The tour a step asks for, or null for a workspace-data step. */
export function stepTour(id: StepId): TourId | null {
  return STEP_TOURS[id] ?? null;
}

/** Whether a tour step is done: the member finished that tour (skipping does not count). */
export function tourStepDone(id: StepId, toursDone: readonly string[]): boolean {
  const tour = stepTour(id);
  return tour !== null && toursDone.includes(tour);
}

/** Where each step's call to action leads. */
export const STEP_HREFS: Record<StepId, string> = {
  workspace: "/dashboard/admin/account/workspace",
  brand: "/dashboard/admin/brand",
  account: "/dashboard/admin/account/social",
  ai: "/dashboard/admin/admin-panel/ai-config",
  team: "/dashboard/admin/account/users",
  idea: "/dashboard/admin/ideas",
  draft: "/dashboard/admin/studio",
  scheduled: "/dashboard/admin/calendar",
  tour: "/dashboard/admin",
  tourIdeas: "/dashboard/admin/ideas",
  tourStudio: "/dashboard/admin/studio",
  tourCalendar: "/dashboard/admin/calendar",
};

const MANAGER_STEPS: readonly StepId[] = ["workspace", "brand", "account", "ai", "team", "idea", "scheduled"];
// Owner/admin steps count any workspace data (sample content included). Editors
// and viewers also get personal tour steps, so their list is never "all set"
// on day one just because the workspace already has content.
const EDITOR_STEPS: readonly StepId[] = ["idea", "draft", "scheduled", "tourIdeas", "tourStudio"];
const VIEWER_STEPS: readonly StepId[] = ["tour", "tourCalendar"];

/** The checklist steps a role sees, in display order. `ai` is owner/admin only. */
export function stepsForRole(role: Role): readonly StepId[] {
  if (hasRole(role, "admin")) return MANAGER_STEPS;
  if (hasRole(role, "editor")) return EDITOR_STEPS;
  return VIEWER_STEPS;
}

export type ChecklistStep = { id: StepId; done: boolean; href: string };
export type StepFlags = Partial<Record<StepId, boolean>>;

/** The role's steps with their done state; a missing flag counts as not done. */
export function buildSteps(role: Role, flags: StepFlags): ChecklistStep[] {
  return stepsForRole(role).map((id) => ({ id, done: flags[id] === true, href: STEP_HREFS[id] }));
}

/** Facts the workspace and brand steps are decided from (singleton rows). */
export type WorkspaceFacts = { siteName?: string; onboardedAt?: number } | null;
export type BrandFacts = { voice?: string; pillars?: string[] } | null;

const filled = (s: string | undefined): boolean => typeof s === "string" && s.trim().length > 0;

/** Named in Settings, or the owner wizard was finished. */
export function workspaceDone(row: WorkspaceFacts): boolean {
  return !!row && (filled(row.siteName) || typeof row.onboardedAt === "number");
}

/** The brand profile has a voice or at least one pillar. */
export function brandDone(row: BrandFacts): boolean {
  return !!row && (filled(row.voice) || (row.pillars ?? []).some(filled));
}

/** A real connection: seeded sample accounts are connected:false with no platform id. */
export function accountConnected(row: { connected: boolean; platformUserId?: string }): boolean {
  return row.connected && filled(row.platformUserId);
}

/** At least one generation provider has its key set (never the key itself). */
export function aiConfigured(providers: ReadonlyArray<{ purpose: string; configured: boolean }>): boolean {
  return providers.some((p) => p.purpose === "generation" && p.configured);
}

export const isTourId = (value: string): value is TourId => (TOUR_IDS as readonly string[]).includes(value);
export const isArticleId = (value: string): value is ArticleId => (ARTICLE_IDS as readonly string[]).includes(value);

/**
 * `list` with `id` appended: unknown ids and duplicates dropped, at most one
 * entry per allowed id (so the stored array can never grow past the allow-list).
 */
export function addId(list: readonly string[] | undefined, id: string, allowed: readonly string[]): string[] {
  return cleanIds([...(list ?? []), id], allowed);
}

/** `list` without `id`, cleaned like addId. */
export function removeId(list: readonly string[] | undefined, id: string, allowed: readonly string[]): string[] {
  return cleanIds((list ?? []).filter((x) => x !== id), allowed);
}

/** Known ids only, first occurrence kept, capped at the allow-list size. */
export function cleanIds(list: readonly string[] | undefined, allowed: readonly string[]): string[] {
  const out: string[] = [];
  for (const x of list ?? []) {
    if (allowed.includes(x) && !out.includes(x)) out.push(x);
  }
  return out.slice(0, allowed.length);
}

export type ProgressRow = {
  welcomeSeenAt?: number;
  checklistDismissedAt?: number;
  toursDone?: string[];
  toursSkipped?: string[];
  articlesRead?: string[];
};

export type OnboardingProgress = {
  welcomeSeenAt: number | null;
  checklistDismissedAt: number | null;
  toursDone: TourId[];
  toursSkipped: TourId[];
  articlesRead: ArticleId[];
};

/** The stored row (or none) as the public progress shape, defaults filled in. */
export function resolveProgress(row: ProgressRow | null | undefined): OnboardingProgress {
  return {
    welcomeSeenAt: row?.welcomeSeenAt ?? null,
    checklistDismissedAt: row?.checklistDismissedAt ?? null,
    toursDone: cleanIds(row?.toursDone, TOUR_IDS) as TourId[],
    toursSkipped: cleanIds(row?.toursSkipped, TOUR_IDS) as TourId[],
    articlesRead: cleanIds(row?.articlesRead, ARTICLE_IDS) as ArticleId[],
  };
}

/**
 * The one-time welcome backfill (onboarding:backfillWelcomeSeen): members who
 * existed before the welcome dialog shipped should not see it. "insert" when
 * they have no progress row, "patch" when the row has no welcomeSeenAt, and
 * "skip" when it is already set (so a second run changes nothing).
 */
export function welcomeBackfillAction(row: ProgressRow | null | undefined): "insert" | "patch" | "skip" {
  if (!row) return "insert";
  return row.welcomeSeenAt == null ? "patch" : "skip";
}

type TourLists = { toursDone: string[]; toursSkipped: string[] };

/** Finishing a tour marks it done and clears an earlier skip. */
export function completeTourLists(row: ProgressRow | null | undefined, tourId: TourId): TourLists {
  return {
    toursDone: addId(row?.toursDone, tourId, TOUR_IDS),
    toursSkipped: removeId(row?.toursSkipped, tourId, TOUR_IDS),
  };
}

/** Skipping a tour that is already done changes nothing. */
export function skipTourLists(row: ProgressRow | null | undefined, tourId: TourId): TourLists {
  const toursDone = cleanIds(row?.toursDone, TOUR_IDS);
  const toursSkipped = toursDone.includes(tourId)
    ? cleanIds(row?.toursSkipped, TOUR_IDS)
    : addId(row?.toursSkipped, tourId, TOUR_IDS);
  return { toursDone, toursSkipped };
}
