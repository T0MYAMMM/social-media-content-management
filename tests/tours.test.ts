import { describe, expect, it } from "vitest";
import { en } from "../lib/i18n/en";
import { id } from "../lib/i18n/id";
import { TOUR_IDS } from "../convex/lib/onboarding";
import {
  TOURS,
  anchorSelector,
  hasPageAnchor,
  isSidebarAnchor,
  normalizePath,
  pickAutoStartTour,
  runnableSteps,
  tourForPath,
  type TourStep,
} from "../lib/onboarding/tours";
import { pickSide } from "../lib/onboarding/tour-placement";

const fresh = { toursDone: [] as string[], toursSkipped: [] as string[] };

describe("TOURS registry", () => {
  it("has one tour per server tour id, keyed by its own id", () => {
    expect(Object.keys(TOURS).sort()).toEqual([...TOUR_IDS].sort());
    for (const [key, tour] of Object.entries(TOURS)) expect(tour.id).toBe(key);
  });

  it("gives every tour 3 to 5 steps with unique, ordered keys", () => {
    for (const tour of Object.values(TOURS)) {
      expect(tour.steps.length).toBeGreaterThanOrEqual(3);
      expect(tour.steps.length).toBeLessThanOrEqual(5);
      expect(tour.steps.map((s) => s.key)).toEqual(tour.steps.map((_, i) => `s${i + 1}`));
    }
  });

  it("gives every tour its own route", () => {
    const routes = Object.values(TOURS).map((t) => t.route);
    expect(new Set(routes).size).toBe(routes.length);
  });

  it("points the accounts tour at Settings, where the accounts page renders", () => {
    expect(TOURS.accounts.route).toBe("/dashboard/admin/account/social");
  });

  it("names anchors <page>.<thing> or nav.<id>", () => {
    for (const tour of Object.values(TOURS)) {
      for (const step of tour.steps) expect(step.anchor).toMatch(/^[a-z]+\.[a-z-]+$/);
    }
  });
});

describe("tour copy", () => {
  type Copy = { name: string } & Record<string, unknown>;
  for (const [locale, dict] of [
    ["en", en],
    ["id", id],
  ] as const) {
    it(`has a name, title and body for every step in ${locale}`, () => {
      for (const tour of Object.values(TOURS)) {
        const copy = dict.tours[tour.id] as unknown as Copy;
        expect(copy.name, `${locale} tours.${tour.id}.name`).toBeTruthy();
        for (const step of tour.steps) {
          const text = copy[step.key] as { title?: unknown; body?: unknown } | undefined;
          expect(typeof text?.title, `${locale} tours.${tour.id}.${step.key}.title`).toBe("string");
          expect(typeof text?.body, `${locale} tours.${tour.id}.${step.key}.body`).toBe("string");
          expect((text?.title as string).length).toBeGreaterThan(0);
          expect((text?.body as string).length).toBeGreaterThan(0);
        }
      }
    });

    it(`has no copy for steps that do not exist in ${locale}`, () => {
      for (const tour of Object.values(TOURS)) {
        const keys = Object.keys(dict.tours[tour.id]).filter((k) => k !== "name");
        expect(keys.sort()).toEqual(tour.steps.map((s) => s.key).sort());
      }
    });
  }
});

describe("normalizePath / tourForPath", () => {
  it("ignores a trailing slash, query and hash", () => {
    expect(normalizePath("/dashboard/admin/ideas/")).toBe("/dashboard/admin/ideas");
    expect(normalizePath("/dashboard/admin/ideas?status=spark#x")).toBe("/dashboard/admin/ideas");
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("")).toBe("/");
  });

  it("matches a page's tour exactly, not its sub-pages", () => {
    expect(tourForPath("/dashboard/admin")?.id).toBe("pulse");
    expect(tourForPath("/dashboard/admin/")?.id).toBe("pulse");
    expect(tourForPath("/dashboard/admin/calendar")?.id).toBe("calendar");
    expect(tourForPath("/dashboard/admin/pipeline")).toBeNull();
    expect(tourForPath("/dashboard/admin/help")).toBeNull();
  });
});

describe("pickAutoStartTour", () => {
  it("starts the page's tour for a new user", () => {
    expect(pickAutoStartTour({ pathname: "/dashboard/admin/ideas", role: "editor", ...fresh })).toBe("ideas");
  });

  it("does not start a finished or skipped tour", () => {
    const base = { pathname: "/dashboard/admin", role: "owner" as const };
    expect(pickAutoStartTour({ ...base, toursDone: ["pulse"], toursSkipped: [] })).toBeNull();
    expect(pickAutoStartTour({ ...base, toursDone: [], toursSkipped: ["pulse"] })).toBeNull();
    expect(pickAutoStartTour({ ...base, toursDone: ["ideas"], toursSkipped: ["studio"] })).toBe("pulse");
  });

  it("respects the tour's minimum role", () => {
    expect(TOURS.studio.minRole).toBe("editor");
    expect(pickAutoStartTour({ pathname: "/dashboard/admin/studio", role: "viewer", ...fresh })).toBeNull();
    expect(pickAutoStartTour({ pathname: "/dashboard/admin/studio", role: "editor", ...fresh })).toBe("studio");
    expect(pickAutoStartTour({ pathname: "/dashboard/admin/studio", role: "owner", ...fresh })).toBe("studio");
  });

  it("starts nothing on a page without a tour", () => {
    expect(pickAutoStartTour({ pathname: "/dashboard/admin/inbox", role: "owner", ...fresh })).toBeNull();
  });
});

describe("runnableSteps", () => {
  const steps: TourStep[] = [
    { anchor: "pulse.stats", key: "s1" },
    { anchor: "pulse.copilot", key: "s2" },
    { anchor: "nav.ideas", key: "s3" },
  ];
  const all = () => true;

  it("keeps every step on desktop when all targets are present", () => {
    expect(runnableSteps(steps, { isMobile: false, hasAnchor: all })).toEqual(steps);
  });

  it("drops sidebar steps on mobile", () => {
    expect(runnableSteps(steps, { isMobile: true, hasAnchor: all }).map((s) => s.anchor)).toEqual([
      "pulse.stats",
      "pulse.copilot",
    ]);
  });

  it("skips steps whose target is missing", () => {
    const present = new Set(["pulse.stats", "nav.ideas"]);
    expect(runnableSteps(steps, { isMobile: false, hasAnchor: (a) => present.has(a) }).map((s) => s.key)).toEqual([
      "s1",
      "s3",
    ]);
  });

  it("returns nothing when no target is on the page", () => {
    expect(runnableSteps(steps, { isMobile: false, hasAnchor: () => false })).toEqual([]);
  });

  it("needs a page target, not only the sidebar, before a tour may start", () => {
    expect(hasPageAnchor(steps, all)).toBe(true);
    expect(hasPageAnchor(steps, (a) => a === "nav.ideas")).toBe(false);
    expect(hasPageAnchor(steps, (a) => a === "pulse.copilot")).toBe(true);
    expect(hasPageAnchor(steps, () => false)).toBe(false);
  });

  it("recognises sidebar anchors and builds selectors", () => {
    expect(isSidebarAnchor("nav.studio")).toBe(true);
    expect(isSidebarAnchor("studio.new")).toBe(false);
    expect(anchorSelector("ideas.new")).toBe('[data-tour="ideas.new"]');
  });
});

describe("pickSide", () => {
  const viewport = { width: 1280, height: 900 };

  it("prefers below the target when there is room", () => {
    expect(pickSide({ top: 100, left: 300, width: 400, height: 120 }, viewport)).toBe("bottom");
  });

  it("goes above when the target sits low", () => {
    expect(pickSide({ top: 700, left: 300, width: 400, height: 120 }, viewport)).toBe("top");
  });

  it("goes beside a tall target that leaves no room above or below", () => {
    expect(pickSide({ top: 170, left: 260, width: 240, height: 680 }, viewport)).toBe("right");
    expect(pickSide({ top: 170, left: 860, width: 400, height: 680 }, viewport)).toBe("left");
  });

  it("puts sidebar targets to the right", () => {
    expect(pickSide({ top: 200, left: 8, width: 220, height: 36 }, viewport, { sidebar: true })).toBe("right");
  });

  it("only counts the on-screen part of a target taller than the viewport", () => {
    expect(pickSide({ top: -400, left: 0, width: 1280, height: 600 }, viewport)).toBe("bottom");
  });

  it("falls back to the roomiest side when nothing fits", () => {
    expect(pickSide({ top: 50, left: 50, width: 1180, height: 800 }, viewport)).toBe("bottom");
  });
});
