import { describe, expect, it } from "vitest";
import {
  foldCaption,
  instagramAspect,
  outsideInstagramShapes,
} from "../components/templates/personal-brand/slices/admin/studio/previewText";
import { pickPublishAccount } from "../convex/lib/publishAccount";

describe("foldCaption", () => {
  it("returns null when the whole caption fits", () => {
    expect(foldCaption("")).toBeNull();
    expect(foldCaption("Short\ncaption ")).toBeNull();
  });
  it("cuts a long caption at a space", () => {
    const cut = foldCaption("word ".repeat(60))!;
    expect(cut.length).toBeLessThanOrEqual(125);
    expect(cut.endsWith("word")).toBe(true);
  });
  it("cuts after two lines", () => {
    expect(foldCaption("one\ntwo\nthree")).toBe("one\ntwo");
  });
  it("never splits an emoji", () => {
    expect(foldCaption("🎉".repeat(200))).toBe("🎉".repeat(125));
  });
});

describe("instagram shapes", () => {
  it("keeps accepted shapes and clamps the rest", () => {
    expect(instagramAspect(undefined)).toBe(1);
    expect(instagramAspect(1.5)).toBe(1.5);
    expect(instagramAspect(9 / 16)).toBe(0.8);
    expect(instagramAspect(3)).toBe(1.91);
  });
  it("flags shapes outside 4:5 to 1.91:1", () => {
    expect(outsideInstagramShapes(undefined)).toBe(false);
    expect(outsideInstagramShapes(1080 / 1350)).toBe(false);
    expect(outsideInstagramShapes(1200 / 628)).toBe(false);
    expect(outsideInstagramShapes(9 / 16)).toBe(true);
  });
});

describe("pickPublishAccount", () => {
  const row = (id: string, connected: boolean, token: boolean) => ({ id, connected, token });
  const pick = (rows: ReturnType<typeof row>[]) => pickPublishAccount(rows, (a) => a.token)?.id ?? null;
  it("prefers a connected account with a token, then any connected one", () => {
    expect(pick([row("a", false, true), row("b", true, false), row("c", true, true)])).toBe("c");
    expect(pick([row("a", false, true), row("b", true, false)])).toBe("b");
    expect(pick([row("a", false, true)])).toBeNull();
  });
});
