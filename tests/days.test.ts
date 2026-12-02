import { describe, expect, it } from "vitest";
import { addDays, dayList, dayStartMs, dayToIso, monthStart, utcDay } from "../convex/lib/days";

describe("UTC days", () => {
  it("converts timestamps to YYYYMMDD in UTC", () => {
    expect(utcDay(Date.UTC(2026, 11, 2, 23, 59))).toBe(20261202);
    expect(utcDay(Date.UTC(2026, 0, 1, 0, 0))).toBe(20260101);
    expect(dayStartMs(20261202)).toBe(Date.UTC(2026, 11, 2));
    expect(dayToIso(20260301)).toBe("2026-03-01");
  });

  it("moves across month and year ends", () => {
    expect(addDays(20261231, 1)).toBe(20270101);
    expect(addDays(20260301, -1)).toBe(20260228);
    expect(addDays(20240301, -1)).toBe(20240229);
    expect(monthStart(20261215)).toBe(20261201);
  });

  it("lists the days ending today, oldest first", () => {
    expect(dayList(20261202, 3)).toEqual([20261130, 20261201, 20261202]);
    expect(dayList(20261202, 1)).toEqual([20261202]);
  });
});
