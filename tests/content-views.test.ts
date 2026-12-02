import { describe, expect, it } from "vitest";
import {
  AGENDA_CAP,
  COLUMN_COUNT_CAP,
  COLUMN_SEARCH_MAX,
  COLUMN_STEP,
  DRAFT_LANES,
  PINNED_PAGE_MAX,
  MAX_RANGE_MS,
  calendarField,
  calendarStages,
  columnLanes,
  columnLimit,
  columnSegments,
  comesAfter,
  decodeCursor,
  encodeCursor,
  eventTs,
  isValidRange,
  matchesAllTerms,
  mergeByField,
  mergeSearchHits,
  positionOf,
  searchTerms,
  sortByEventTs,
  takePage,
  type Lane,
  type LaneRow,
  type Platform,
  type Position,
  type SortableRow,
  type Stage,
} from "../convex/lib/contentViews";
import { COUNT_BADGE_CAP, cappedCount, pageWindow, slicePage } from "../convex/lib/paging";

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
    expect(columnLimit(1e6)).toBe(COLUMN_SEARCH_MAX);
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

describe("search terms", () => {
  it("splits a search into distinct lower-case words", () => {
    expect(searchTerms("  Seed 07  seed ")).toEqual(["seed", "07"]);
    expect(searchTerms("")).toEqual([]);
  });

  it("needs every word in the title or the caption", () => {
    const terms = searchTerms("seed 07");
    expect(matchesAllTerms({ title: "Seed 07", caption: "" }, terms)).toBe(true);
    expect(matchesAllTerms({ title: "Seed", caption: "Episode 07" }, terms)).toBe(true);
    expect(matchesAllTerms({ title: "Seed 12", caption: "no number" }, terms)).toBe(false);
    expect(matchesAllTerms({ title: "anything" }, [])).toBe(true);
  });

  it("drops hits that miss a word before applying the limit", () => {
    const hit = (id: string, title: string) => ({ _id: id, title, caption: "" });
    const a = hit("a", "seed 01");
    const b = hit("b", "seed 07");
    const c = hit("c", "seed 07 again");
    expect(mergeSearchHits([[a, b, c]], 1, "seed 07")).toEqual({ items: [b], hasMore: true });
    expect(mergeSearchHits([[a, b]], 5, "seed 07")).toEqual({ items: [b], hasMore: false });
  });
});

describe("count caps", () => {
  it("caps column and Pulse counts like the other badges (99+)", () => {
    expect(COLUMN_COUNT_CAP).toBe(COUNT_BADGE_CAP);
    expect(cappedCount(COLUMN_COUNT_CAP + 1, COLUMN_COUNT_CAP)).toEqual({ count: 99, capped: true });
    expect(cappedCount(COLUMN_COUNT_CAP, COLUMN_COUNT_CAP)).toEqual({ count: 99, capped: false });
  });

  it("caps the Agenda total at 200 and keeps its numbered pages", () => {
    const rows = Array.from({ length: AGENDA_CAP }, (_, i) => i);
    const last = slicePage(rows, pageWindow(10, 20), { cap: AGENDA_CAP, scanCapped: true });
    expect(last).toMatchObject({ total: 200, totalPages: 10, capped: true });
    expect(last.items).toEqual(rows.slice(180, 200));
    expect(slicePage(rows, pageWindow(11, 20), { cap: AGENDA_CAP }).items).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Cursor pages
// ---------------------------------------------------------------------------

type Doc = SortableRow & { platform: Platform };

/**
 * readPage (convex/contentViews.ts) against an in-memory table: each stage and
 * platform is an index range read in lane order after the start position.
 */
function readPageInMemory(
  table: readonly Doc[],
  lanes: readonly Lane[],
  opts: { numItems: number; cursor: string | null; endCursor?: string | null },
) {
  const start = decodeCursor(opts.cursor, lanes.length);
  const end = decodeCursor(opts.endCursor, lanes.length);
  const want = end ? PINNED_PAGE_MAX : opts.numItems;
  const read: LaneRow<Doc>[] = [];
  for (let i = start?.lane ?? 0; i < lanes.length; i++) {
    if (end && i > end.lane) break;
    const lane = lanes[i];
    const limit = want + 1 - read.length;
    const lists = lane.stages.flatMap((stage) =>
      (["instagram", "threads"] as const).map((p) =>
        mergeByField(
          [table.filter((r) => r.stage === stage && r.platform === p)],
          lane.field,
          lane.order,
          Number.POSITIVE_INFINITY,
        )
          .filter((r) => !start || start.lane !== i || comesAfter(r, i, lanes, start))
          .slice(0, limit),
      ),
    );
    read.push(...mergeByField(lists, lane.field, lane.order, limit).map((row) => ({ row, lane: i })));
    if (read.length > want) break;
  }
  return takePage(read, lanes, opts.numItems, { cursor: opts.cursor, end });
}

function scheduledTable(): Doc[] {
  const docs: Doc[] = [];
  let ct = 0;
  const add = (stage: Stage, scheduledAt: number | undefined, platform: Platform) =>
    docs.push({ _id: `d${++ct}`, _creationTime: ct, stage, createdAt: ct, scheduledAt, platform });
  // Many items share a time (bulk scheduling), on both platforms.
  for (let i = 0; i < 700; i++) add("scheduled", 1_000 + Math.floor(i / 7), i % 2 ? "threads" : "instagram");
  for (let i = 0; i < 30; i++) add("failed", 500 + (i % 3), "instagram");
  for (let i = 0; i < 3; i++) add("publishing", 900, "threads");
  add("failed", undefined, "threads");
  return docs;
}

describe("cursor pages", () => {
  it("round-trips a position and ignores unreadable cursors", () => {
    const pos: Position = { lane: 2, value: null, ct: 17.5 };
    expect(decodeCursor(encodeCursor(pos), 3)).toEqual(pos);
    expect(decodeCursor(encodeCursor(pos), 2)).toBeNull();
    expect(decodeCursor("", 3)).toBeNull();
    expect(decodeCursor("{nope", 3)).toBeNull();
    expect(decodeCursor('[0,"x",1]', 3)).toBeNull();
  });

  it("orders rows by lane, then value and creation time in the lane's direction", () => {
    const lanes = columnLanes("scheduled");
    const failed = row({ stage: "failed", scheduledAt: 50 });
    const pos = positionOf(failed, 0, "scheduledAt");
    expect(comesAfter(row({ stage: "failed", scheduledAt: 40 }), 0, lanes, pos)).toBe(true);
    expect(comesAfter(row({ stage: "failed", scheduledAt: 60 }), 0, lanes, pos)).toBe(false);
    expect(comesAfter(failed, 0, lanes, pos)).toBe(false);
    expect(comesAfter(row({ stage: "scheduled", scheduledAt: 1 }), 2, lanes, pos)).toBe(true);
    // Same value in a descending lane: a row created earlier comes after.
    const twin = { ...failed, _id: "twin", _creationTime: failed._creationTime - 0.5 };
    expect(comesAfter(twin, 0, lanes, pos)).toBe(true);
  });

  it("reaches every card of a long Scheduled column, in order, without repeats", () => {
    const table = scheduledTable();
    const lanes = columnLanes("scheduled");
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 100; guard++) {
      const page = readPageInMemory(table, lanes, { numItems: COLUMN_STEP, cursor });
      seen.push(...page.page.map((r) => r._id));
      if (page.isDone) break;
      cursor = page.continueCursor;
    }
    expect(seen).toHaveLength(table.length);
    expect(new Set(seen).size).toBe(table.length);
    const byId = new Map(table.map((d) => [d._id, d]));
    const stages = seen.map((id) => byId.get(id)!.stage);
    expect(stages.indexOf("publishing")).toBe(31);
    expect(stages.lastIndexOf("failed")).toBe(30);
    const queue = seen.slice(34).map((id) => byId.get(id)!.scheduledAt!);
    expect(queue).toEqual([...queue].sort((a, b) => a - b));
  });

  it("keeps a pinned page whole when rows are added inside it", () => {
    const table = scheduledTable();
    const lanes = columnLanes("scheduled");
    const first = readPageInMemory(table, lanes, { numItems: COLUMN_STEP, cursor: null });
    const second = readPageInMemory(table, lanes, { numItems: COLUMN_STEP, cursor: first.continueCursor });
    // A new failed item lands at the top of the first page.
    const added: Doc = { _id: "new", _creationTime: 9_999, stage: "failed", createdAt: 9_999, scheduledAt: 999, platform: "threads" };
    const after = [...table, added];
    const pinned = readPageInMemory(after, lanes, { numItems: COLUMN_STEP, cursor: null, endCursor: first.continueCursor });
    expect(pinned.page).toHaveLength(COLUMN_STEP + 1);
    expect(pinned.page[0]._id).toBe("new");
    expect(pinned.page.at(-1)!._id).toBe(first.page.at(-1)!._id);
    const open = readPageInMemory(after, lanes, { numItems: COLUMN_STEP, cursor: first.continueCursor });
    expect(open.page.map((r) => r._id)).toEqual(second.page.map((r) => r._id));
  });

  it("pages Studio drafts newest first across stages and skips published", () => {
    const table: Doc[] = [];
    const stages: Stage[] = ["ideation", "production", "published", "scheduled", "failed"];
    for (let i = 1; i <= 60; i++) {
      table.push({ _id: `s${i}`, _creationTime: i, stage: stages[i % 5], createdAt: i, platform: i % 2 ? "threads" : "instagram" });
    }
    const seen: number[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 10; guard++) {
      const page = readPageInMemory(table, DRAFT_LANES, { numItems: 7, cursor });
      seen.push(...page.page.map((r) => r.createdAt));
      if (page.isDone) break;
      cursor = page.continueCursor;
    }
    const expected = table.filter((d) => d.stage !== "published").map((d) => d.createdAt).sort((a, b) => b - a);
    expect(seen).toEqual(expected);
  });

  it("ends an empty view at once", () => {
    expect(readPageInMemory([], columnLanes("ideation"), { numItems: 20, cursor: null })).toEqual({
      page: [],
      isDone: true,
      continueCursor: "",
    });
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
