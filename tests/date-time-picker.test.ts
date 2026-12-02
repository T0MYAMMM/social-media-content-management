import { describe, expect, it } from "vitest";
import {
  ceilToStep,
  clampToMin,
  dayPeriodLabels,
  hourLabel,
  hourOptions,
  minuteOptions,
  uses12HourClock,
  withTime,
} from "../lib/date-time-picker";

describe("date-time picker helpers", () => {
  it("follows the locale's clock", () => {
    expect(uses12HourClock("en")).toBe(true);
    expect(uses12HourClock("id-ID")).toBe(false);
    expect(dayPeriodLabels("en")).toEqual(["AM", "PM"]);
  });

  it("sets a local wall-clock time on a day", () => {
    const ts = withTime(new Date(2026, 11, 8, 23, 59, 30), 8, 44);
    const d = new Date(ts);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()]).toEqual([
      2026, 11, 8, 8, 44, 0,
    ]);
  });

  it("rounds up to the next step and keeps exact marks", () => {
    const at = withTime(new Date(2026, 11, 8), 14, 43);
    expect(new Date(ceilToStep(at, 5)).getMinutes()).toBe(45);
    const exact = withTime(new Date(2026, 11, 8), 14, 45);
    expect(ceilToStep(exact, 5)).toBe(exact);
  });

  it("moves a time before the minimum up to the first allowed step", () => {
    const min = withTime(new Date(2026, 11, 8), 14, 43);
    const early = withTime(new Date(2026, 11, 8), 9, 0);
    expect(clampToMin(early, min, 5)).toBe(withTime(new Date(2026, 11, 8), 14, 45));
    const late = withTime(new Date(2026, 11, 9), 9, 0);
    expect(clampToMin(late, min, 5)).toBe(late);
    expect(clampToMin(early, undefined, 5)).toBe(early);
  });

  it("offers every step plus an off-step current minute", () => {
    expect(minuteOptions(15)).toEqual([0, 15, 30, 45]);
    expect(minuteOptions(15, 44)).toEqual([0, 15, 30, 44, 45]);
    expect(minuteOptions(15, 30)).toEqual([0, 15, 30, 45]);
  });

  it("lists hours for 24 h and for each half of a 12 h day", () => {
    expect(hourOptions(false, false)).toHaveLength(24);
    expect(hourOptions(true, false)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(hourOptions(true, true)[0]).toBe(12);
    expect(hourLabel(0, true)).toBe("12");
    expect(hourLabel(13, true)).toBe("1");
    expect(hourLabel(7, false)).toBe("07");
  });
});
