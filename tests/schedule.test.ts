import { describe, expect, it } from "vitest";
import {
  parseLocalInput,
  timezoneLabel,
  toLocalInputValue,
} from "../components/templates/personal-brand/slices/admin/studio/schedule";

describe("schedule helpers", () => {
  it("round-trips a wall-clock input value through epoch ms", () => {
    const value = "2026-11-03T14:30";
    const ts = parseLocalInput(value);
    expect(ts).not.toBeNull();
    expect(toLocalInputValue(ts as number)).toBe(value);
  });

  it("rejects empty / invalid input", () => {
    expect(parseLocalInput("")).toBeNull();
    expect(parseLocalInput("not-a-date")).toBeNull();
  });

  it("labels the timezone with an explicit UTC offset", () => {
    expect(timezoneLabel(new Date(2026, 10, 3))).toMatch(/\(UTC[+-]\d{2}:\d{2}\)$/);
  });
});
