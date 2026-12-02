import { describe, expect, it } from "vitest";
import { NOTIFICATION_DEFAULTS, NOTIFICATION_KEYS, pickPrefs, resolvePrefs } from "../convex/lib/notifications";

describe("resolvePrefs", () => {
  it("uses the defaults when nothing is stored", () => {
    expect(resolvePrefs(null)).toEqual(NOTIFICATION_DEFAULTS);
    expect(resolvePrefs({})).toEqual({ publishFailed: true, publishSucceeded: false, inboxNew: true, tokenExpiring: true });
  });

  it("lets stored booleans win and ignores everything else", () => {
    expect(resolvePrefs({ inboxNew: false, publishSucceeded: true, userId: "u1", tokenExpiring: "no" })).toEqual({
      publishFailed: true,
      publishSucceeded: true,
      inboxNew: false,
      tokenExpiring: true,
    });
  });
});

describe("pickPrefs", () => {
  it("keeps only known boolean keys", () => {
    expect(pickPrefs({ inboxNew: false, publishFailed: undefined, email: true, admin: true })).toEqual({ inboxNew: false });
  });

  it("covers every alert key", () => {
    expect(NOTIFICATION_KEYS).toEqual(["publishFailed", "publishSucceeded", "inboxNew", "tokenExpiring"]);
  });
});
