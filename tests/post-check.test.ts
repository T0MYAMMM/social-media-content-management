import { describe, expect, it } from "vitest";
import { checkPost } from "../components/templates/personal-brand/slices/admin/studio/postCheck";
import type { MediaAsset } from "../components/templates/personal-brand/shared/types";

const asset = (id: string, contentType: string | null) => [id, { id, contentType } as MediaAsset] as const;
const draft = { platform: "instagram" as const, format: "carousel" as const, caption: "hi 🎉", mediaAssetIds: ["a", "b"] };

describe("checkPost", () => {
  it("uses the limit and the counting of the chosen platform", () => {
    expect(checkPost(draft, new Map())).toMatchObject({ used: 5, limit: 2200 });
    expect(checkPost({ ...draft, platform: "threads" }, new Map())).toMatchObject({ used: 7, limit: 500 });
  });
  it("reports nothing missing while the media loads", () => {
    expect(checkPost(draft, undefined)).toMatchObject({ problems: [], unknownTypes: [] });
  });
  it("reports missing media, wrong types and unknown types", () => {
    expect(checkPost(draft, new Map([asset("a", "image/jpeg")])).problems[0]).toMatch(/could not be found/);
    expect(checkPost(draft, new Map([asset("a", "image/png"), asset("b", null)]))).toMatchObject({
      problems: ["Instagram only accepts JPEG images. Replace image 1."],
      unknownTypes: [2],
    });
  });
  it("does not ask for JPEG on Threads", () => {
    const one = { ...draft, platform: "threads" as const, format: "post" as const, mediaAssetIds: ["a"] };
    expect(checkPost(one, new Map([asset("a", null)]))).toMatchObject({ problems: [], unknownTypes: [] });
  });
});
