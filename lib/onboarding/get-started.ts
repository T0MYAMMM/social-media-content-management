// Who sees which onboarding surface: the owner setup wizard, the welcome dialog
// for invited members and the Getting-started card on Pulse. Pure (no React),
// tested in tests/get-started.test.ts.

import type { Role } from "@/convex/lib/roles";

/**
 * The setup wizard runs until the workspace is onboarded, and only for members
 * who may change workspace settings (owner, admin). Everyone else skips it,
 * because its last step saves settings, which their role cannot do.
 */
export function shouldShowWizard(input: {
  onboarded: boolean;
  canManageWorkspace: boolean;
  finishedThisSession: boolean;
}): boolean {
  return !input.onboarded && input.canManageWorkspace && !input.finishedThisSession;
}

/**
 * The welcome dialog is for invited members who have not seen it yet. The owner
 * created the workspace, so it never needs one. An admin who ran the setup
 * wizard is marked as having seen it when the wizard closes.
 */
export function shouldShowWelcome(input: { role: Role; welcomeSeenAt: number | null }): boolean {
  return input.role !== "owner" && input.welcomeSeenAt === null;
}

/** How far through the checklist the member is. */
export function checklistProgress(steps: readonly { done: boolean }[]): {
  done: number;
  total: number;
  allDone: boolean;
} {
  const done = steps.filter((s) => s.done).length;
  return { done, total: steps.length, allDone: steps.length > 0 && done === steps.length };
}

export type GetStartedView = "hidden" | "steps" | "allSet";

/**
 * What the Getting-started card shows. A dismissed checklist stays hidden. When
 * every step is done the card shows "You're all set" once: the first render
 * dismisses it on the server and latches `allSetShown`, so it stays on screen
 * until the member closes it or leaves the page, and is gone on the next visit.
 */
export function getStartedView(input: {
  dismissed: boolean;
  allDone: boolean;
  allSetShown: boolean;
}): GetStartedView {
  if (input.allSetShown) return "allSet";
  if (input.dismissed) return "hidden";
  return input.allDone ? "allSet" : "steps";
}

/** The four growth stages of the motif, from 0 steps done to all done. */
export type Growth = "seed" | "sprout" | "bud" | "bloom";

/** The plant that matches the progress: seed at the start, bloom when everything is done. */
export function growthFor(done: number, total: number): Growth {
  if (total <= 0 || done <= 0) return "seed";
  if (done >= total) return "bloom";
  return done / total < 0.5 ? "sprout" : "bud";
}
