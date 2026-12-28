import { describe, expect, it } from "vitest";
import { exportAll, importAll } from "../convex/backup";
import { byIds } from "../convex/media";
import { fakeConvex, handlerOf } from "./fake-convex";

const asset = { source: "upload", url: "https://x/a", thumbUrl: "https://x/a", width: 1, height: 1, alt: "", tags: [], createdAt: 1 };

async function ownerCtx() {
  const f = fakeConvex({ identity: "users:1" });
  await f.ctx.db.insert("users", { name: "Owner", role: "owner" });
  return f;
}

describe("media.byIds", () => {
  it("adds the stored file's type, and null for linked images", async () => {
    const f = await ownerCtx();
    const file = await f.ctx.db.insert("_storage", { contentType: "image/png" });
    const stored = await f.ctx.db.insert("mediaAssets", { ...asset, storageId: file });
    const linked = await f.ctx.db.insert("mediaAssets", { ...asset, source: "url" });
    const rows = (await handlerOf(byIds)(f.ctx, { ids: [stored, linked, "mediaAssets:999"] })) as { contentType: string | null }[];
    expect(rows.map((r) => r.contentType)).toEqual(["image/png", null]);
  });
});

describe("backup restore", () => {
  it("keeps a stored file id of this deployment and drops one from another", async () => {
    const f = await ownerCtx();
    const file = await f.ctx.db.insert("_storage", { contentType: "image/jpeg" });
    await f.ctx.db.insert("mediaAssets", { ...asset, storageId: file });
    await f.ctx.db.insert("mediaAssets", { ...asset, storageId: "other-deployment-file" });
    const snapshot = await handlerOf(exportAll)(f.ctx, {});
    await handlerOf(importAll)(f.ctx, { snapshot });
    expect(f.rows("mediaAssets").map((r) => r.storageId)).toEqual([file, undefined]);
  });
});
