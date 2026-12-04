import { describe, expect, it } from "vitest";
import { googlePhotosState, metaState, parseOAuthState, safeReturnPath } from "../lib/oauth-state";

const NONCE = "0f8e2c1a-5b7d-4c3e-9a10-2b3c4d5e6f70";

describe("parseOAuthState", () => {
  it("reads a Meta state", () => {
    const state = metaState("instagram", "acc123", NONCE);
    expect(parseOAuthState(state, state)).toEqual({ kind: "meta", platform: "instagram", accountId: "acc123" });
    const threads = metaState("threads", "acc9", NONCE);
    expect(parseOAuthState(threads, threads)).toEqual({ kind: "meta", platform: "threads", accountId: "acc9" });
  });

  it("reads a Google Photos state", () => {
    const state = googlePhotosState(NONCE);
    expect(state).toBe(`google.photos.${NONCE}`);
    expect(parseOAuthState(state, state)).toEqual({ kind: "google" });
  });

  it("rejects a state that differs from the stored one", () => {
    const stored = googlePhotosState(NONCE);
    expect(parseOAuthState(googlePhotosState("other"), stored)).toEqual({ kind: "invalid" });
    expect(parseOAuthState(metaState("instagram", "evil", NONCE), metaState("instagram", "acc", NONCE))).toEqual({
      kind: "invalid",
    });
  });

  it("rejects empty or missing values", () => {
    expect(parseOAuthState(null, null)).toEqual({ kind: "invalid" });
    expect(parseOAuthState("", "")).toEqual({ kind: "invalid" });
    expect(parseOAuthState(googlePhotosState(NONCE), null)).toEqual({ kind: "invalid" });
    expect(parseOAuthState(undefined, googlePhotosState(NONCE))).toEqual({ kind: "invalid" });
  });

  it("rejects malformed states even when they match the stored one", () => {
    for (const bad of [
      "google.photos.",
      "google.photos.a.b",
      "facebook.acc.nonce",
      "instagram..nonce",
      "instagram.acc.",
      "instagram.acc",
      "instagram.acc.nonce.extra",
      "google.drive.nonce",
    ]) {
      expect(parseOAuthState(bad, bad), bad).toEqual({ kind: "invalid" });
    }
  });
});

describe("safeReturnPath", () => {
  it("keeps dashboard paths with a query", () => {
    expect(safeReturnPath("/dashboard/admin/gallery")).toBe("/dashboard/admin/gallery");
    expect(safeReturnPath("/dashboard/admin/gallery?page=2&source=upload")).toBe(
      "/dashboard/admin/gallery?page=2&source=upload",
    );
  });

  it("rejects anything outside the dashboard", () => {
    for (const bad of [
      null,
      undefined,
      "",
      "/",
      "/dashboard",
      "/login",
      "https://evil.example/dashboard/",
      "//evil.example/dashboard/",
      "/\\evil.example",
      "/dashboard/\\evil",
      "/dashboard/admin\n/x",
      "dashboard/admin",
      "javascript:alert(1)",
    ]) {
      expect(safeReturnPath(bad), String(bad)).toBeNull();
    }
  });
});
