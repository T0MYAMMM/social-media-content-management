import { describe, expect, it } from "vitest";
import { imageSrc, initials } from "../lib/initials";

describe("initials", () => {
  it("takes up to two initials from a name or handle", () => {
    expect(initials("Jane Doe")).toBe("JD");
    expect(initials("@jane.doe_studio")).toBe("JD");
    expect(initials("cadence")).toBe("C");
    expect(initials("  ")).toBe("?");
  });
});

describe("imageSrc", () => {
  it("treats an empty url as no image", () => {
    expect(imageSrc("")).toBeUndefined();
    expect(imageSrc("   ")).toBeUndefined();
    expect(imageSrc(undefined)).toBeUndefined();
    expect(imageSrc(null)).toBeUndefined();
    expect(imageSrc("https://x.test/a.png")).toBe("https://x.test/a.png");
  });
});
