import { describe, expect, it } from "vitest";
import { en } from "../lib/i18n/en";
import { id } from "../lib/i18n/id";
import { ARTICLE_IDS, TOUR_IDS } from "../convex/lib/onboarding";
import {
  adjacentArticles,
  articleBlocks,
  articleHref,
  isArticleId,
  normalizePath,
  tourForPath,
  tourState,
  toursForRole,
} from "../lib/onboarding/help";
import { TOURS } from "../lib/onboarding/tours";

describe("help articles in the dictionaries", () => {
  for (const [locale, dict] of [
    ["en", en],
    ["id", id],
  ] as const) {
    it(`${locale} has a title, summary and body for every article`, () => {
      for (const articleId of ARTICLE_IDS) {
        const article = dict.help.articles[articleId];
        expect(article.title.trim(), articleId).not.toBe("");
        expect(article.summary.trim(), articleId).not.toBe("");
        const blocks = articleBlocks(article.body);
        expect(blocks.length, articleId).toBeGreaterThan(0);
        // Every body key is a known block kind, so nothing is silently dropped.
        for (const key of Object.keys(article.body)) expect(key).toMatch(/^(p|h|s|tip)\d+$/);
      }
    });

    it(`${locale} has no articles beyond the allow-list`, () => {
      expect(Object.keys(dict.help.articles).sort()).toEqual([...ARTICLE_IDS].sort());
    });

    it(`${locale} names every tour`, () => {
      for (const tourId of TOUR_IDS) {
        expect(dict.help.tours.items[tourId].title.trim()).not.toBe("");
        expect(dict.help.tours.items[tourId].body.trim()).not.toBe("");
      }
    });
  }

  it("id keeps the same body keys as en, in the same order", () => {
    for (const articleId of ARTICLE_IDS) {
      expect(Object.keys(id.help.articles[articleId].body)).toEqual(Object.keys(en.help.articles[articleId].body));
    }
  });
});

describe("articleBlocks", () => {
  it("keeps key order and groups consecutive steps into one list", () => {
    expect(articleBlocks({ p1: "Intro", s1: "One", s2: "Two", h1: "Next", s3: "Three", tip1: "Psst" })).toEqual([
      { kind: "p", text: "Intro" },
      { kind: "steps", items: ["One", "Two"] },
      { kind: "h", text: "Next" },
      { kind: "steps", items: ["Three"] },
      { kind: "tip", text: "Psst" },
    ]);
  });

  it("ignores unknown keys", () => {
    expect(articleBlocks({ title: "x", p1: "Body", step: "y" })).toEqual([{ kind: "p", text: "Body" }]);
  });
});

describe("articles", () => {
  it("recognises only allow-listed ids", () => {
    expect(isArticleId("pipeline")).toBe(true);
    expect(isArticleId("nope")).toBe(false);
    expect(isArticleId(undefined)).toBe(false);
  });

  it("links to the article route", () => {
    expect(articleHref("copilot")).toBe("/dashboard/admin/help/copilot");
  });

  it("finds neighbours in reading order", () => {
    expect(adjacentArticles(ARTICLE_IDS[0])).toEqual({ prev: null, next: ARTICLE_IDS[1] });
    expect(adjacentArticles(ARTICLE_IDS[ARTICLE_IDS.length - 1])).toEqual({
      prev: ARTICLE_IDS[ARTICLE_IDS.length - 2],
      next: null,
    });
  });
});

describe("tours in the help hub", () => {
  it("trims trailing slashes but keeps the root", () => {
    expect(normalizePath("/dashboard/admin/")).toBe("/dashboard/admin");
    expect(normalizePath("/")).toBe("/");
  });

  it("filters tours by the role's minimum", () => {
    const viewer = toursForRole("viewer").map((t) => t.id);
    const editor = toursForRole("editor").map((t) => t.id);
    for (const tourId of TOUR_IDS) {
      expect(editor.includes(tourId) || TOURS[tourId].minRole === "admin" || TOURS[tourId].minRole === "owner").toBe(true);
      expect(viewer.includes(tourId)).toBe(TOURS[tourId].minRole === "viewer");
    }
  });

  it("finds the tour for the current page", () => {
    expect(tourForPath("/dashboard/admin/", "viewer")).toBe("pulse");
    expect(tourForPath(TOURS.calendar.route, "editor")).toBe("calendar");
    expect(tourForPath("/dashboard/admin/inbox", "owner")).toBeNull();
  });

  it("hides a tour the role may not take", () => {
    const tours = { ...TOURS, studio: { ...TOURS.studio, minRole: "editor" as const } };
    expect(tourForPath(TOURS.studio.route, "viewer", tours)).toBeNull();
    expect(tourForPath(TOURS.studio.route, "editor", tours)).toBe("studio");
  });

  it("reports done over skipped", () => {
    expect(tourState("pulse", { toursDone: ["pulse"], toursSkipped: ["pulse"] })).toBe("done");
    expect(tourState("pulse", { toursDone: [], toursSkipped: ["pulse"] })).toBe("skipped");
    expect(tourState("pulse", { toursDone: [], toursSkipped: [] })).toBe("new");
  });
});
