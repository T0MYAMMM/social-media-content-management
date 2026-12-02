import { describe, expect, it } from "vitest";
import { dayKey, dayRange, gridRange, groupByDay, monthGrid, monthParam, monthRange, parseMonth } from "../lib/calendar";

const dec2026 = new Date(2026, 11, 1);

describe("month parameter", () => {
  it("round-trips a month", () => {
    expect(monthParam(new Date(2026, 0, 15))).toBe("2026-01");
    expect(parseMonth("2026-12", new Date(2020, 5, 5))).toEqual(dec2026);
  });

  it("falls back to the given month when the value is missing or invalid", () => {
    const now = new Date(2026, 11, 2, 15, 30);
    expect(parseMonth(undefined, now)).toEqual(dec2026);
    expect(parseMonth("2026-13", now)).toEqual(dec2026);
    expect(parseMonth("26-1", now)).toEqual(dec2026);
  });
});

describe("monthGrid", () => {
  it("starts on the Sunday on or before the 1st and covers six weeks", () => {
    const grid = monthGrid(dec2026);
    expect(grid).toHaveLength(42);
    expect(grid[0]).toEqual(new Date(2026, 10, 29)); // Sunday, Nov 29
    expect(grid[2]).toEqual(dec2026); // Tuesday, Dec 1
    expect(grid[41]).toEqual(new Date(2027, 0, 9));
  });

  it("starts on the 1st when the month begins on a Sunday", () => {
    expect(monthGrid(new Date(2026, 1, 10))[0]).toEqual(new Date(2026, 1, 1));
  });
});

describe("ranges", () => {
  it("covers the whole grid, end exclusive", () => {
    expect(gridRange(dec2026)).toEqual({
      start: new Date(2026, 10, 29).getTime(),
      end: new Date(2027, 0, 10).getTime(),
    });
  });

  it("covers the month and one day", () => {
    expect(monthRange(new Date(2026, 11, 20))).toEqual({
      start: dec2026.getTime(),
      end: new Date(2027, 0, 1).getTime(),
    });
    expect(dayRange(new Date(2026, 11, 2, 13, 45))).toEqual({
      start: new Date(2026, 11, 2).getTime(),
      end: new Date(2026, 11, 3).getTime(),
    });
  });
});

describe("groupByDay", () => {
  it("groups consecutive rows of the same local day", () => {
    const rows = [
      new Date(2026, 11, 2, 9).getTime(),
      new Date(2026, 11, 2, 18).getTime(),
      new Date(2026, 11, 4, 8).getTime(),
    ];
    const groups = groupByDay(rows, (r) => r);
    expect(groups.map((g) => [g.key, g.rows.length])).toEqual([
      [dayKey(rows[0]), 2],
      [dayKey(rows[2]), 1],
    ]);
  });
});
