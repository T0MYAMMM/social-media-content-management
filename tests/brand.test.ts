import { describe, expect, it } from "vitest";
import { usableBrandName } from "../lib/brand";

describe("usableBrandName", () => {
  it("returns real names trimmed", () => expect(usableBrandName("  Acme Studio ")).toBe("Acme Studio"));
  it("treats blank, missing and placeholder names as unset", () => {
    for (const v of [undefined, null, "", "   ", "Your Brand", "your brand"]) expect(usableBrandName(v)).toBeUndefined();
  });
});
