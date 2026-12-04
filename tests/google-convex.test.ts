import { afterEach, describe, expect, it, vi } from "vitest";
import * as connections from "../convex/googleConnections";
import * as googlePhotos from "../convex/features/integrations/google_photos";
import { freshAccessToken } from "../convex/features/integrations/google_photos";
import { remove as removeMember } from "../convex/members";
import { remove as removeMedia } from "../convex/media";
import { NOT_ADMIN_MESSAGE } from "../convex/lib/auth";
import { FORBIDDEN_MESSAGE } from "../convex/lib/roles";
import { GOOGLE_MISCONFIGURED_NOTICE, GOOGLE_RECONNECT_NOTICE } from "../convex/lib/googleOAuth";
import { encryptToken } from "../convex/lib/tokenCrypto";
import { fakeConvex, handlerOf } from "./fake-convex";

// Convex functions run against the in-memory fake in tests/fake-convex.ts
// (the repo has no convex-test).

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function seedConnection(f: ReturnType<typeof fakeConvex>, userId: string, refreshToken = "sealed-rt-1") {
  return await f.ctx.db.insert("googleConnections", {
    userId,
    refreshToken,
    accessToken: "sealed-at-1",
    accessTokenExpiresAt: 1,
    scope: "s",
    connectedAt: 1,
  });
}

describe("googleConnections", () => {
  it("save replaces an earlier connection for the user", async () => {
    const f = fakeConvex();
    await seedConnection(f, "users:1");
    await seedConnection(f, "users:2");
    await handlerOf(connections.save)(f.ctx, {
      userId: "users:1",
      refreshToken: "sealed-rt-new",
      accessToken: "sealed-at-new",
      accessTokenExpiresAt: 5,
      scope: "s",
    });
    const mine = f.rows("googleConnections").filter((r) => r.userId === "users:1");
    expect(mine).toHaveLength(1);
    expect(mine[0].refreshToken).toBe("sealed-rt-new");
    expect(f.rows("googleConnections")).toHaveLength(2);
  });

  it("setAccessToken writes only while the row still holds the refresh token it used", async () => {
    const f = fakeConvex();
    await seedConnection(f, "users:1", "sealed-rt-1");
    const set = handlerOf(connections.setAccessToken);

    const ok = await set(f.ctx, {
      userId: "users:1",
      expectedRefreshToken: "sealed-rt-1",
      accessToken: "sealed-at-2",
      accessTokenExpiresAt: 10,
      refreshToken: "sealed-rt-2",
    });
    expect(ok).toBe(true);
    expect(f.rows("googleConnections")[0]).toMatchObject({ accessToken: "sealed-at-2", refreshToken: "sealed-rt-2" });

    // A slower refresh that started from rt-1 loses.
    const stale = await set(f.ctx, {
      userId: "users:1",
      expectedRefreshToken: "sealed-rt-1",
      accessToken: "sealed-at-old",
      accessTokenExpiresAt: 9,
    });
    expect(stale).toBe(false);
    expect(f.rows("googleConnections")[0]).toMatchObject({ accessToken: "sealed-at-2", refreshToken: "sealed-rt-2" });
  });

  it("remove keeps a reconnected row when given the old refresh token", async () => {
    const f = fakeConvex();
    await seedConnection(f, "users:1", "sealed-rt-new");
    const remove = handlerOf(connections.remove);
    expect(await remove(f.ctx, { userId: "users:1", expectedRefreshToken: "sealed-rt-old" })).toBe(false);
    expect(f.rows("googleConnections")).toHaveLength(1);
    expect(await remove(f.ctx, { userId: "users:1" })).toBe(true);
    expect(f.rows("googleConnections")).toHaveLength(0);
  });

  it("insertImportedAsset adds a gallery row once and drops the duplicate's file", async () => {
    const f = fakeConvex();
    const insert = handlerOf(connections.insertImportedAsset);
    const asset = { storageId: "_storage:a", externalId: "gp:1", width: 2048, height: 1536 };
    const id = await insert(f.ctx, asset);
    expect(id).toBeTruthy();
    expect(f.rows("mediaAssets")[0]).toMatchObject({
      source: "google-photos",
      url: "https://files.example/_storage:a",
      storageId: "_storage:a",
      alt: "",
      externalId: "gp:1",
    });
    // A second import of the same photo (e.g. the same session twice at once) loses.
    expect(await insert(f.ctx, { ...asset, storageId: "_storage:b" })).toBeNull();
    expect(f.rows("mediaAssets")).toHaveLength(1);
    expect(f.storageDeleted).toEqual(["_storage:b"]);
    expect(await handlerOf(connections.existingExternalIds)(f.ctx, { externalIds: ["gp:1", "gp:2"] })).toEqual(["gp:1"]);
  });
});

describe("members.remove", () => {
  it("deletes the member's Google connection and schedules the revoke", async () => {
    const f = fakeConvex({ identity: "users:1" });
    await f.ctx.db.insert("users", { name: "Owner", role: "owner" });
    const target = await f.ctx.db.insert("users", { name: "Ed", role: "editor" });
    await seedConnection(f, target, "sealed-rt-ed");
    await handlerOf(removeMember)(f.ctx, { userId: target });
    expect(f.rows("googleConnections")).toHaveLength(0);
    expect(f.scheduled).toEqual([
      { name: "googleConnections:revokeSealed", args: { sealedRefreshToken: "sealed-rt-ed" } },
    ]);
  });
});

describe("media.remove", () => {
  it("deletes the stored file with the row", async () => {
    const f = fakeConvex({ identity: "users:1" });
    await f.ctx.db.insert("users", { name: "Ed", role: "editor" });
    const base = { url: "u", thumbUrl: "u", width: 1, height: 1, alt: "", tags: [], createdAt: 1 };
    const withFile = await f.ctx.db.insert("mediaAssets", { ...base, source: "upload", storageId: "_storage:9" });
    const linked = await f.ctx.db.insert("mediaAssets", { ...base, source: "url" });
    await handlerOf(removeMedia)(f.ctx, { id: withFile });
    await handlerOf(removeMedia)(f.ctx, { id: linked });
    expect(f.rows("mediaAssets")).toHaveLength(0);
    expect(f.storageDeleted).toEqual(["_storage:9"]);
  });
});

describe("google_photos role gate", () => {
  const ACTIONS = [
    ["authorizeUrl", { redirectUri: "https://x/dashboard/admin/oauth/callback", state: "s" }],
    ["exchangeCode", { code: "c", redirectUri: "https://x/dashboard/admin/oauth/callback" }],
    ["disconnect", {}],
    ["createPickerSession", {}],
    ["pollPickerSession", { sessionId: "s1" }],
    ["cancelPickerSession", { sessionId: "s1" }],
    ["importPickedMedia", { sessionId: "s1" }],
  ] as const;

  it("refuses viewers and signed-out callers on every action", async () => {
    for (const [name, args] of ACTIONS) {
      const fn = handlerOf(googlePhotos[name]);
      const asViewer = fakeConvex().actionCtx({
        "users:authContext": () => ({ userId: "users:1", sessionId: null, role: "viewer" }),
      });
      await expect(fn(asViewer, args), name).rejects.toThrow(FORBIDDEN_MESSAGE);
      const signedOut = fakeConvex().actionCtx({ "users:authContext": () => null });
      await expect(fn(signedOut, args), name).rejects.toThrow(NOT_ADMIN_MESSAGE);
    }
  });

  it("lets an editor through (and answers with a notice when Google is not set up)", async () => {
    vi.stubEnv("GOOGLE_PHOTOS_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_PHOTOS_CLIENT_SECRET", "");
    const ctx = fakeConvex().actionCtx({
      "users:authContext": () => ({ userId: "users:1", sessionId: null, role: "editor" }),
    });
    const res = await handlerOf(googlePhotos.authorizeUrl)(ctx, {
      redirectUri: "https://x/dashboard/admin/oauth/callback",
      state: "s",
    });
    expect(res).toMatchObject({ ok: false });
  });

  it("myConnection reports the caller's own connection without tokens", async () => {
    const f = fakeConvex({ identity: "users:1" });
    await f.ctx.db.insert("users", { name: "Ed", role: "editor" });
    await seedConnection(f, "users:2");
    const query = handlerOf(googlePhotos.myConnection);
    expect(await query(f.ctx, {})).toEqual({ connected: false, connectedAt: null });
    await seedConnection(f, "users:1");
    expect(await query(f.ctx, {})).toEqual({ connected: true, connectedAt: 1 });
  });
});

describe("freshAccessToken", () => {
  const KEY = Buffer.from(new Uint8Array(32).fill(7)).toString("base64");

  async function setup(reply: { status: number; body: unknown }) {
    vi.stubEnv("GOOGLE_PHOTOS_CLIENT_ID", "cid");
    vi.stubEnv("GOOGLE_PHOTOS_CLIENT_SECRET", "csecret");
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", KEY);
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(reply.body), { status: reply.status }));
    const row = {
      _id: "googleConnections:1",
      userId: "users:1",
      refreshToken: await encryptToken("rt-1", KEY),
      accessToken: await encryptToken("at-old", KEY),
      accessTokenExpiresAt: Date.now() + 5 * 60_000, // 5 minutes left
    };
    const calls: { name: string; args: Record<string, unknown> }[] = [];
    const ctx = fakeConvex().actionCtx({
      "googleConnections:getForUser": () => row,
      "googleConnections:setAccessToken": (args) => (calls.push({ name: "set", args }), true),
      "googleConnections:remove": (args) => (calls.push({ name: "remove", args }), true),
    });
    return { ctx, row, calls };
  }

  it("uses the stored token while it lasts longer than the margin", async () => {
    const { ctx, calls } = await setup({ status: 500, body: {} });
    const res = await freshAccessToken(ctx as never, "users:1" as never);
    expect(res).toEqual({ ok: true, token: "at-old" });
    expect(calls).toEqual([]);
  });

  it("refreshes before an import when less than 10 minutes are left, with the token it used as the guard", async () => {
    const { ctx, row, calls } = await setup({ status: 200, body: { access_token: "at-new", expires_in: 3600 } });
    const res = await freshAccessToken(ctx as never, "users:1" as never, { minValidityMs: 10 * 60_000 });
    expect(res).toEqual({ ok: true, token: "at-new" });
    expect(calls).toHaveLength(1);
    expect(calls[0].args.expectedRefreshToken).toBe(row.refreshToken);
    expect(String(calls[0].args.accessToken)).toMatch(/^v1:/);
  });

  it("deletes the connection on invalid_grant", async () => {
    const { ctx, row, calls } = await setup({ status: 400, body: { error: "invalid_grant" } });
    const res = await freshAccessToken(ctx as never, "users:1" as never, { force: true });
    expect(res).toEqual({ ok: false, notice: GOOGLE_RECONNECT_NOTICE });
    expect(calls).toEqual([{ name: "remove", args: { userId: "users:1", expectedRefreshToken: row.refreshToken } }]);
  });

  it("keeps the connection when the OAuth client is wrong", async () => {
    const { ctx, calls } = await setup({ status: 401, body: { error: "invalid_client" } });
    const res = await freshAccessToken(ctx as never, "users:1" as never, { force: true });
    expect(res).toEqual({ ok: false, notice: GOOGLE_MISCONFIGURED_NOTICE });
    expect(calls).toEqual([]);
  });
});
