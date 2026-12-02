import { describe, expect, it } from "vitest";
import {
  COLUMN_SEARCH_MAX,
  COLUMN_STEP,
  canLoadMoreMatches,
  nextLimit,
  parseCollapsed,
  toggleCollapsed,
} from "../lib/column-cap";

describe("nextLimit", () => {
  it("adds one step per Load more and stops at the search maximum", () => {
    expect(nextLimit(COLUMN_STEP)).toBe(COLUMN_STEP * 2);
    expect(nextLimit(COLUMN_SEARCH_MAX - 5)).toBe(COLUMN_SEARCH_MAX);
  });
});

describe("canLoadMoreMatches", () => {
  it("offers more matches only below the cap", () => {
    expect(canLoadMoreMatches(COLUMN_STEP, true)).toBe(true);
    expect(canLoadMoreMatches(COLUMN_STEP, false)).toBe(false);
    // At the cap the button would do nothing, so the column shows a hint instead.
    expect(canLoadMoreMatches(COLUMN_SEARCH_MAX, true)).toBe(false);
  });
});

describe("parseCollapsed", () => {
  it("reads a saved list in board order and ignores unknown columns", () => {
    expect(parseCollapsed('["published","nope","ideation"]')).toEqual(["ideation", "published"]);
  });

  it("treats missing or broken values as nothing collapsed", () => {
    expect(parseCollapsed(null)).toEqual([]);
    expect(parseCollapsed("{")).toEqual([]);
    expect(parseCollapsed('{"a":1}')).toEqual([]);
  });
});

describe("toggleCollapsed", () => {
  it("adds and removes a column", () => {
    expect(toggleCollapsed([], "published")).toEqual(["published"]);
    expect(toggleCollapsed(["ideation", "published"], "ideation")).toEqual(["published"]);
  });
});
