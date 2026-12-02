import { describe, expect, it } from "vitest";
import { timezoneLabel } from "../components/templates/personal-brand/slices/admin/studio/schedule";

describe("schedule helpers", () => {
  it("labels the timezone with an explicit UTC offset", () => {
    expect(timezoneLabel(new Date(2026, 10, 3))).toMatch(/\(UTC[+-]\d{2}:\d{2}\)$/);
  });
});
