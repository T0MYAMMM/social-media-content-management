import { describe, expect, it } from "vitest";
import {
  ARTICLE_IDS,
  STEP_HREFS,
  STEP_IDS,
  TOUR_IDS,
  accountConnected,
  addId,
  aiConfigured,
  brandDone,
  buildSteps,
  cleanIds,
  completeTourLists,
  isArticleId,
  isTourId,
  removeId,
  resolveProgress,
  skipTourLists,
  stepTour,
  stepsForRole,
  tourStepDone,
  welcomeBackfillAction,
  workspaceDone,
} from "../convex/lib/onboarding";
import { TOURS } from "../lib/onboarding/tours";
import { providerStatus } from "../convex/lib/aiStatus";

describe("stepsForRole", () => {
  it("gives owners and admins the workspace setup steps, ai included", () => {
    const steps = ["workspace", "brand", "account", "ai", "team", "idea", "scheduled"];
    expect(stepsForRole("owner")).toEqual(steps);
    expect(stepsForRole("admin")).toEqual(steps);
  });

  it("gives editors the content steps plus the Ideation and Studio tours, never ai", () => {
    expect(stepsForRole("editor")).toEqual(["idea", "draft", "scheduled", "tourIdeas", "tourStudio"]);
    expect(stepsForRole("editor")).not.toContain("ai");
  });

  it("gives viewers the Pulse and Calendar tours", () => {
    expect(stepsForRole("viewer")).toEqual(["tour", "tourCalendar"]);
  });

  it("always leaves editors and viewers a personal step, whatever the workspace holds", () => {
    for (const role of ["editor", "viewer"] as const) {
      const allData = { idea: true, draft: true, scheduled: true };
      expect(buildSteps(role, allData).some((s) => !s.done)).toBe(true);
    }
  });
});

describe("buildSteps", () => {
  it("marks steps done from the flags and adds each href", () => {
    expect(buildSteps("editor", { idea: true, draft: false, ai: true })).toEqual([
      { id: "idea", done: true, href: "/dashboard/admin/ideas" },
      { id: "draft", done: false, href: "/dashboard/admin/studio" },
      { id: "scheduled", done: false, href: "/dashboard/admin/calendar" },
      { id: "tourIdeas", done: false, href: "/dashboard/admin/ideas" },
      { id: "tourStudio", done: false, href: "/dashboard/admin/studio" },
    ]);
  });

  it("treats a missing flag as not done", () => {
    expect(buildSteps("viewer", {})).toEqual([
      { id: "tour", done: false, href: "/dashboard/admin" },
      { id: "tourCalendar", done: false, href: "/dashboard/admin/calendar" },
    ]);
  });

  it("has an href for every step", () => {
    for (const id of STEP_IDS) expect(STEP_HREFS[id]).toMatch(/^\/dashboard\/admin/);
  });
});

describe("step facts", () => {
  it("counts the workspace as named once it has a name or the wizard finished", () => {
    expect(workspaceDone(null)).toBe(false);
    expect(workspaceDone({})).toBe(false);
    expect(workspaceDone({ siteName: "   " })).toBe(false);
    expect(workspaceDone({ siteName: "Acme" })).toBe(true);
    expect(workspaceDone({ onboardedAt: 1 })).toBe(true);
  });

  it("counts the brand profile as filled once it has a voice or a pillar", () => {
    expect(brandDone(null)).toBe(false);
    expect(brandDone({ voice: "", pillars: [] })).toBe(false);
    expect(brandDone({ pillars: [" "] })).toBe(false);
    expect(brandDone({ voice: "Warm, direct" })).toBe(true);
    expect(brandDone({ pillars: ["Education"] })).toBe(true);
  });

  it("only counts a real account connection", () => {
    expect(accountConnected({ connected: false })).toBe(false);
    expect(accountConnected({ connected: true })).toBe(false);
    expect(accountConnected({ connected: true, platformUserId: "" })).toBe(false);
    expect(accountConnected({ connected: false, platformUserId: "123" })).toBe(false);
    expect(accountConnected({ connected: true, platformUserId: "123" })).toBe(true);
  });

  it("needs a generation provider for ai (an embeddings key alone is not enough)", () => {
    expect(aiConfigured(providerStatus({}).providers)).toBe(false);
    expect(aiConfigured(providerStatus({ OPENAI_API_KEY: "x" }).providers)).toBe(false);
    expect(aiConfigured(providerStatus({ ANTHROPIC_API_KEY: "x" }).providers)).toBe(true);
  });
});

describe("id allow-lists", () => {
  it("lists the tours and articles the UI ships", () => {
    expect(TOUR_IDS).toEqual(["pulse", "ideas", "studio", "calendar", "accounts"]);
    expect(ARTICLE_IDS).toHaveLength(8);
  });

  it("accepts known ids only", () => {
    expect(isTourId("pulse")).toBe(true);
    expect(isTourId("Pulse")).toBe(false);
    expect(isTourId("__proto__")).toBe(false);
    expect(isArticleId("copilot")).toBe(true);
    expect(isArticleId("pulse")).toBe(false);
  });
});

describe("cleanIds / addId / removeId", () => {
  it("drops unknown ids and duplicates, keeping first-seen order", () => {
    expect(cleanIds(["studio", "x", "pulse", "studio"], TOUR_IDS)).toEqual(["studio", "pulse"]);
    expect(cleanIds(undefined, TOUR_IDS)).toEqual([]);
  });

  it("never grows past the allow-list", () => {
    let list: string[] = [];
    for (let i = 0; i < 3; i++) for (const id of TOUR_IDS) list = addId(list, id, TOUR_IDS);
    expect(list).toEqual([...TOUR_IDS]);
  });

  it("adds once and removes cleanly", () => {
    expect(addId(["pulse"], "pulse", TOUR_IDS)).toEqual(["pulse"]);
    expect(addId(undefined, "ideas", TOUR_IDS)).toEqual(["ideas"]);
    expect(removeId(["pulse", "ideas"], "pulse", TOUR_IDS)).toEqual(["ideas"]);
    expect(removeId(undefined, "pulse", TOUR_IDS)).toEqual([]);
  });
});

describe("resolveProgress", () => {
  it("fills defaults when nothing is stored", () => {
    expect(resolveProgress(null)).toEqual({
      welcomeSeenAt: null,
      checklistDismissedAt: null,
      toursDone: [],
      toursSkipped: [],
      articlesRead: [],
    });
  });

  it("returns stored values, cleaned", () => {
    expect(
      resolveProgress({ welcomeSeenAt: 5, toursDone: ["pulse", "pulse", "gone"], articlesRead: ["pipeline", "old"] }),
    ).toEqual({
      welcomeSeenAt: 5,
      checklistDismissedAt: null,
      toursDone: ["pulse"],
      toursSkipped: [],
      articlesRead: ["pipeline"],
    });
  });
});

describe("tour lists", () => {
  it("completing a tour marks it done and clears its skip", () => {
    expect(completeTourLists({ toursDone: [], toursSkipped: ["ideas", "pulse"] }, "pulse")).toEqual({
      toursDone: ["pulse"],
      toursSkipped: ["ideas"],
    });
  });

  it("skipping records the skip unless the tour is already done", () => {
    expect(skipTourLists(null, "studio")).toEqual({ toursDone: [], toursSkipped: ["studio"] });
    expect(skipTourLists({ toursDone: ["studio"], toursSkipped: [] }, "studio")).toEqual({
      toursDone: ["studio"],
      toursSkipped: [],
    });
  });
});

describe("tour steps", () => {
  it("maps each tour step to its tour, and data steps to none", () => {
    expect(stepTour("tour")).toBe("pulse");
    expect(stepTour("tourIdeas")).toBe("ideas");
    expect(stepTour("tourStudio")).toBe("studio");
    expect(stepTour("tourCalendar")).toBe("calendar");
    expect(stepTour("idea")).toBeNull();
    expect(stepTour("scheduled")).toBeNull();
  });

  it("links each tour step to its tour's page", () => {
    for (const id of STEP_IDS) {
      const tour = stepTour(id);
      if (tour) expect(STEP_HREFS[id]).toBe(TOURS[tour].route);
    }
  });

  it("is done only once the tour is finished (a skip does not count)", () => {
    expect(tourStepDone("tourCalendar", [])).toBe(false);
    expect(tourStepDone("tourCalendar", ["pulse"])).toBe(false);
    expect(tourStepDone("tourCalendar", ["calendar"])).toBe(true);
    expect(tourStepDone("tour", ["pulse"])).toBe(true);
    expect(tourStepDone("idea", ["pulse", "ideas"])).toBe(false);
  });
});

describe("welcomeBackfillAction", () => {
  it("inserts a row for a member without one", () => {
    expect(welcomeBackfillAction(null)).toBe("insert");
    expect(welcomeBackfillAction(undefined)).toBe("insert");
  });

  it("patches a row that has no welcomeSeenAt yet", () => {
    expect(welcomeBackfillAction({ toursDone: ["pulse"] })).toBe("patch");
  });

  it("leaves a row that already has welcomeSeenAt (idempotent)", () => {
    expect(welcomeBackfillAction({ welcomeSeenAt: 1 })).toBe("skip");
    expect(welcomeBackfillAction({ welcomeSeenAt: 0 })).toBe("skip");
  });
});
