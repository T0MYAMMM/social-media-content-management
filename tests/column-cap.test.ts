import { describe, expect, it } from "vitest";
import { capColumn } from "../lib/column-cap";

const items = Array.from({ length: 25 }, (_, i) => i);

describe("capColumn", () => {
  it("shows the first `limit` cards and counts the rest", () => {
    const { shown, hidden } = capColumn(items, false, 20);
    expect(shown).toEqual(items.slice(0, 20));
    expect(hidden).toBe(5);
  });

  it("shows everything once expanded", () => {
    expect(capColumn(items, true, 20)).toEqual({ shown: items, hidden: 0 });
  });

  it("hides nothing when the column fits", () => {
    expect(capColumn(items.slice(0, 20), false, 20).hidden).toBe(0);
  });
});
