import { describe, expect, it } from "vitest";
import {
  COUNT_BADGE_CAP,
  DEFAULT_PAGE_SIZE,
  PAGE_SCAN_CAP,
  cappedCount,
  collectMatches,
  matchesText,
  pageWindow,
  searchText,
  slicePage,
} from "../convex/lib/paging";

async function* rows<T>(list: T[], seen: { n: number }) {
  for (const row of list) {
    seen.n++;
    yield row;
  }
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe("pageWindow", () => {
  it("defaults to page 1 of 20", () => {
    expect(pageWindow(undefined, undefined)).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE, start: 0, end: 20 });
  });

  it("clamps the page and the size", () => {
    expect(pageWindow(-3, 10)).toEqual({ page: 1, pageSize: 10, start: 0, end: 10 });
    expect(pageWindow(3, 5000).pageSize).toBe(100);
    expect(pageWindow(Number.NaN, Number.NaN)).toEqual({ page: 1, pageSize: 20, start: 0, end: 20 });
    expect(pageWindow(2, 50, { defaultSize: 25, maxSize: 40 }).pageSize).toBe(40);
  });
});

describe("slicePage", () => {
  it("slices the requested page and reports totals", () => {
    const page = slicePage(range(45), pageWindow(3, 20));
    expect(page).toEqual({ items: [41, 42, 43, 44, 45], page: 3, pageSize: 20, total: 45, totalPages: 3, capped: false });
  });

  it("returns an empty page past the end", () => {
    const page = slicePage(range(5), pageWindow(4, 10));
    expect(page.items).toEqual([]);
    expect(page.totalPages).toBe(1);
  });

  it("is one empty page with no rows", () => {
    expect(slicePage([], pageWindow(1, 20))).toMatchObject({ items: [], total: 0, totalPages: 1, capped: false });
  });

  it("caps the total and never shows the extra row read to detect it", () => {
    const page = slicePage(range(PAGE_SCAN_CAP + 1), pageWindow(50, 20));
    expect(page.total).toBe(PAGE_SCAN_CAP);
    expect(page.capped).toBe(true);
    expect(page.totalPages).toBe(50);
    expect(page.items.at(-1)).toBe(PAGE_SCAN_CAP);
    expect(slicePage(range(7), pageWindow(1, 5), { cap: 6 }).items).toEqual([1, 2, 3, 4, 5]);
    expect(slicePage(range(7), pageWindow(2, 5), { cap: 6 }).items).toEqual([6]);
  });

  it("is capped when the walk stopped at its row limit", () => {
    expect(slicePage(range(3), pageWindow(1, 20), { scanCapped: true }).capped).toBe(true);
  });
});

describe("collectMatches", () => {
  it("keeps matches and stops after cap + 1 of them", async () => {
    const seen = { n: 0 };
    const { matches, scanCapped } = await collectMatches(rows(range(100), seen), (n) => n % 2 === 0, { cap: 3 });
    expect(matches).toEqual([2, 4, 6, 8]);
    expect(seen.n).toBe(8);
    expect(scanCapped).toBe(false);
  });

  it("stops reading at the row limit and says so", async () => {
    const seen = { n: 0 };
    const { matches, scanCapped } = await collectMatches(rows(range(100), seen), (n) => n > 90, { scanLimit: 10 });
    expect(matches).toEqual([]);
    expect(scanCapped).toBe(true);
    expect(seen.n).toBeLessThanOrEqual(11);
  });

  it("is not capped when the rows end exactly at the limit", async () => {
    const { matches, scanCapped } = await collectMatches(rows(range(10), { n: 0 }), () => true, { scanLimit: 10 });
    expect(matches).toHaveLength(10);
    expect(scanCapped).toBe(false);
  });
});

describe("counts and search", () => {
  it("caps a count read with take(cap + 1)", () => {
    expect(cappedCount(12)).toEqual({ count: 12, capped: false });
    expect(cappedCount(PAGE_SCAN_CAP + 1)).toEqual({ count: PAGE_SCAN_CAP, capped: true });
  });

  it("caps badge counts at 99, read with take(100)", () => {
    expect(COUNT_BADGE_CAP).toBe(99);
    expect(cappedCount(99, COUNT_BADGE_CAP)).toEqual({ count: 99, capped: false });
    expect(cappedCount(COUNT_BADGE_CAP + 1, COUNT_BADGE_CAP)).toEqual({ count: 99, capped: true });
  });

  it("matches the search text anywhere in the fields, ignoring case", () => {
    expect(searchText("  Morning Light ")).toBe("morning light");
    expect(matchesText(["Morning light on the desk", "studio"], searchText("LIGHT on"))).toBe(true);
    expect(matchesText(["desk", "studio"], "morning")).toBe(false);
    expect(matchesText(["anything"], searchText("   "))).toBe(true);
  });
});
