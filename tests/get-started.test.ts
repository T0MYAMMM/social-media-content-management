import { describe, expect, it } from "vitest";
import {
  checklistProgress,
  getStartedView,
  growthFor,
  shouldShowWelcome,
  shouldShowWizard,
} from "../lib/onboarding/get-started";

describe("shouldShowWizard", () => {
  it("shows the wizard to an owner or admin until the workspace is onboarded", () => {
    expect(shouldShowWizard({ onboarded: false, canManageWorkspace: true, finishedThisSession: false })).toBe(true);
    expect(shouldShowWizard({ onboarded: true, canManageWorkspace: true, finishedThisSession: false })).toBe(false);
  });

  it("never shows the wizard to an editor or viewer, so they cannot get stuck", () => {
    expect(shouldShowWizard({ onboarded: false, canManageWorkspace: false, finishedThisSession: false })).toBe(false);
  });

  it("hides the wizard once it was finished or skipped in this session", () => {
    expect(shouldShowWizard({ onboarded: false, canManageWorkspace: true, finishedThisSession: true })).toBe(false);
  });
});

describe("shouldShowWelcome", () => {
  it("never welcomes the owner", () => {
    expect(shouldShowWelcome({ role: "owner", welcomeSeenAt: null })).toBe(false);
  });

  it("welcomes an invited admin, editor or viewer who has not seen it", () => {
    for (const role of ["admin", "editor", "viewer"] as const) {
      expect(shouldShowWelcome({ role, welcomeSeenAt: null })).toBe(true);
    }
  });

  it("does not welcome a member twice", () => {
    expect(shouldShowWelcome({ role: "editor", welcomeSeenAt: 1_700_000_000_000 })).toBe(false);
    expect(shouldShowWelcome({ role: "viewer", welcomeSeenAt: 0 })).toBe(false);
  });
});

describe("checklistProgress", () => {
  it("counts the done steps", () => {
    expect(checklistProgress([{ done: true }, { done: false }, { done: true }])).toEqual({
      done: 2,
      total: 3,
      allDone: false,
    });
  });

  it("is all done only when every step is done", () => {
    expect(checklistProgress([{ done: true }]).allDone).toBe(true);
    expect(checklistProgress([]).allDone).toBe(false);
  });
});

describe("getStartedView", () => {
  it("shows the steps while some are open", () => {
    expect(getStartedView({ dismissed: false, allDone: false, allSetShown: false })).toBe("steps");
  });

  it("hides a dismissed checklist", () => {
    expect(getStartedView({ dismissed: true, allDone: false, allSetShown: false })).toBe("hidden");
    expect(getStartedView({ dismissed: true, allDone: true, allSetShown: false })).toBe("hidden");
  });

  it("shows the all-set state when everything is done, and keeps it after the server dismisses it", () => {
    expect(getStartedView({ dismissed: false, allDone: true, allSetShown: false })).toBe("allSet");
    expect(getStartedView({ dismissed: true, allDone: true, allSetShown: true })).toBe("allSet");
  });
});

describe("growthFor", () => {
  it("grows from seed to bloom", () => {
    expect(growthFor(0, 7)).toBe("seed");
    expect(growthFor(1, 7)).toBe("sprout");
    expect(growthFor(3, 7)).toBe("sprout");
    expect(growthFor(4, 7)).toBe("bud");
    expect(growthFor(6, 7)).toBe("bud");
    expect(growthFor(7, 7)).toBe("bloom");
  });

  it("treats an empty list as a seed", () => {
    expect(growthFor(0, 0)).toBe("seed");
  });
});
