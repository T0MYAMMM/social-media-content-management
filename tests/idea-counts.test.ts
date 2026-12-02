import { describe, expect, it } from "vitest";
import { openIdeas } from "../lib/idea-counts";

describe("openIdeas", () => {
  it("adds spark and exploring", () => {
    expect(openIdeas({ spark: { count: 4, capped: false }, exploring: { count: 2, capped: false } })).toEqual({
      count: 6,
      capped: false,
    });
  });

  it("is capped when either column is", () => {
    expect(openIdeas({ spark: { count: 1000, capped: true }, exploring: { count: 3, capped: false } }).capped).toBe(true);
  });
});
