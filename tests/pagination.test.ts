import { describe, expect, it } from "vitest";
import { pageRange, pageSlots } from "../lib/pagination";

describe("pageSlots", () => {
  it("lists every page when there are few", () => {
    expect(pageSlots(1, 1)).toEqual([1]);
    expect(pageSlots(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("puts gaps around the current page", () => {
    expect(pageSlots(10, 20)).toEqual([1, "gap", 9, 10, 11, "gap", 20]);
  });

  it("shows a single skipped page instead of a gap", () => {
    expect(pageSlots(4, 20)).toEqual([1, 2, 3, 4, 5, "gap", 20]);
    expect(pageSlots(17, 20)).toEqual([1, "gap", 16, 17, 18, 19, 20]);
  });

  it("clamps an out-of-range page", () => {
    expect(pageSlots(99, 3)).toEqual([1, 2, 3]);
    expect(pageSlots(0, 0)).toEqual([1]);
  });
});

describe("pageRange", () => {
  it("returns the rows shown on a page", () => {
    expect(pageRange(1, 25, 132)).toEqual({ start: 1, end: 25 });
    expect(pageRange(6, 25, 132)).toEqual({ start: 126, end: 132 });
  });

  it("is empty with no rows", () => {
    expect(pageRange(1, 25, 0)).toEqual({ start: 0, end: 0 });
  });
});
