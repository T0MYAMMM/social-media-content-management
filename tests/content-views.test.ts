import { describe, expect, it } from "vitest";
import {
  COLUMN_MAX,
  COLUMN_STEP,
  MAX_RANGE_MS,
  calendarField,
  calendarStages,
  columnLimit,
  columnSegments,
  eventTs,
  isValidRange,
  mergeByField,
  mergeSearchHits,
  sortByEventTs,
  type SortableRow,
  type Stage,
} from "../convex/lib/contentViews";

let n = 0;
function row(over: Partial<SortableRow> & { stage?: Stage } = {}): SortableRow {
  n++;
  return { _id: `id${n}`, _creationTime: n, stage: "ideation", createdAt: n, ...over };
}

describe("columnSegments", () => {
  it("puts failed items first in the Scheduled column, then publishing, then the queue soonest first", () => {
    expect(columnSegments("scheduled")).toEqual([
      { stage: "failed", field: "scheduledAt", order: "desc" },
      { stage: "publishing", field: "scheduledAt", order: "asc" },
      { stage: "scheduled", field: "scheduledAt", order: "asc" },
    ]);
  });

  it("shows drafts newest first and published by publish time", () => {
    expect(columnSegments("ideation")).toEqual([{ stage: "ideation", field: "createdAt", order: "desc" }]);
    expect(columnSegments("production")).toEqual([{ stage: "production", field: "createdAt", order: "desc" }]);
    expect(columnSegments("published")).toEqual([{ stage: "published", field: "publishedAt", order: "desc" }]);
  });
});

describe("columnLimit", () => {
  it("defaults to one step and clamps", () => {
    expect(columnLimit(undefined)).toBe(COLUMN_STEP);
    expect(columnLimit(Number.NaN)).toBe(COLUMN_STEP);
    expect(columnLimit(0)).toBe(1);
    expect(columnLimit(45.7)).toBe(45);
    expect(columnLimit(1e6)).toBe(COLUMN_MAX);
  });
});

describe("mergeByField", () => {
  it("merges two platform lists newest first and keeps the limit", () => {
    const ig = [row({ createdAt: 50 }), row({ createdAt: 30 }), row({ createdAt: 10 })];
    const th = [row({ createdAt: 40 }), row({ createdAt: 20 })];
    const merged = mergeByField([ig, th], "createdAt", "desc", 4);
    expect(merged.map((r) => r.createdAt)).toEqual([50, 40, 30, 20]);
  });

  it("sorts ascending and puts a missing value first, as an index does", () => {
    const a = row({ scheduledAt: 300 });
    const b = row({ scheduledAt: undefined });
    const c = row({ scheduledAt: 100 });
    expect(mergeByField([[a], [b, c]], "scheduledAt", "asc", 10)).toEqual([b, c, a]);
  });

  it("breaks ties by creation time in the same direction", () => {
    const first = row({ createdAt: 5 });
    const second = row({ createdAt: 5 });
    expect(mergeByField([[second], [first]], "createdAt", "desc", 2)).toEqual([second, first]);
    expect(mergeByField([[second], [first]], "createdAt", "asc", 2)).toEqual([first, second]);
  });
});

describe("mergeSearchHits", () => {
  it("keeps title hits first and drops caption duplicates", () => {
    const a = { _id: "a" };
    const b = { _id: "b" };
    const c = { _id: "c" };
    expect(mergeSearchHits([[a, b], [b, c]], 10)).toEqual({ items: [a, b, c], hasMore: false });
  });

  it("reports more when distinct hits pass the limit", () => {
    const hits = [{ _id: "a" }, { _id: "b" }, { _id: "c" }];
    expect(mergeSearchHits([hits], 2)).toEqual({ items: hits.slice(0, 2), hasMore: true });
    expect(mergeSearchHits([hits.slice(0, 2), hits.slice(0, 2)], 2).hasMore).toBe(false);
  });
});

describe("calendar", () => {
  it("maps the status filter to stages", () => {
    expect(calendarStages(undefined)).toEqual(["scheduled", "publishing", "failed", "published"]);
    expect(calendarStages("all")).toEqual(["scheduled", "publishing", "failed", "published"]);
    expect(calendarStages("scheduled")).toEqual(["scheduled", "publishing"]);
    expect(calendarStages("published")).toEqual(["published"]);
    expect(calendarStages("failed")).toEqual(["failed"]);
  });

  it("places published items by publish time and the rest by schedule", () => {
    expect(calendarField("published")).toBe("publishedAt");
    expect(calendarField("failed")).toBe("scheduledAt");
    expect(eventTs({ stage: "published", publishedAt: 9, scheduledAt: 5 })).toBe(9);
    expect(eventTs({ stage: "failed", scheduledAt: 5 })).toBe(5);
    expect(eventTs({ stage: "production", scheduledAt: 5 })).toBeNull();
    expect(eventTs({ stage: "published" })).toBeNull();
  });

  it("sorts events earliest first", () => {
    const late = row({ stage: "scheduled", scheduledAt: 200 });
    const early = row({ stage: "published", publishedAt: 100 });
    expect(sortByEventTs([late, early])).toEqual([early, late]);
  });

  it("accepts ranges up to the limit only", () => {
    expect(isValidRange(0, 1)).toBe(true);
    expect(isValidRange(0, MAX_RANGE_MS)).toBe(true);
    expect(isValidRange(0, MAX_RANGE_MS + 1)).toBe(false);
    expect(isValidRange(5, 5)).toBe(false);
    expect(isValidRange(Number.NaN, 5)).toBe(false);
  });
});
