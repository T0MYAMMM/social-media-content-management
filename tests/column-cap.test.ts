import { describe, expect, it } from "vitest";
import { COLUMN_STEP, nextLimit, parseCollapsed, toggleCollapsed } from "../lib/column-cap";
import { COLUMN_MAX } from "../convex/lib/contentViews";

describe("nextLimit", () => {
  it("adds one step per Load more and stops at the column maximum", () => {
    expect(nextLimit(COLUMN_STEP)).toBe(COLUMN_STEP * 2);
    expect(nextLimit(COLUMN_MAX - 5)).toBe(COLUMN_MAX);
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
