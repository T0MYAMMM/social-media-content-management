import { describe, expect, it } from "vitest";
import {
  TOKEN_EXPIRING_MS,
  redactAccount,
  resolveCredentials,
  stripSecrets,
  tokenStatus,
  type AccountRow,
} from "../convex/lib/accountTokens";

const SECRET = "EAAG-super-secret-long-lived-token";
const row = (over: Partial<AccountRow> = {}): AccountRow =>
  ({
    _id: "acc1",
    _creationTime: 1,
    platform: "instagram",
    handle: "cadence",
    displayName: "Cadence",
    avatarUrl: "",
    followers: 1,
    following: 1,
    connected: true,
    platformUserId: "178414",
    accessToken: SECRET,
    tokenExpiresAt: Date.now() + 60 * 86_400_000,
    ...over,
  }) as AccountRow;

describe("token redaction", () => {
  it("redactAccount never contains the token, anywhere in the serialised shape", () => {
    const shape = redactAccount(row());
    expect("accessToken" in shape).toBe(false);
    expect(JSON.stringify(shape)).not.toContain(SECRET);
    expect(shape.hasToken).toBe(true);
    expect(shape.platformUserId).toBe("178414");
    expect(shape.tokenExpiresAt).toBeGreaterThan(Date.now());
  });

  it("reports hasToken=false when there is none", () => {
    expect(redactAccount(row({ accessToken: undefined })).hasToken).toBe(false);
    expect(redactAccount(row({ accessToken: "" })).hasToken).toBe(false);
  });

  it("stripSecrets (used for backups) drops the token but keeps the rest", () => {
    const out = stripSecrets(row());
    expect(JSON.stringify(out)).not.toContain(SECRET);
    expect(out.handle).toBe("cadence");
  });
});

describe("tokenStatus", () => {
  const now = 1_000_000;
  it("covers every state", () => {
    expect(tokenStatus({ connected: false, hasToken: false }, now)).toBe("disconnected");
    expect(tokenStatus({ connected: true, hasToken: false }, now)).toBe("no_token");
    expect(tokenStatus({ connected: true, hasToken: true, tokenExpiresAt: now - 1 }, now)).toBe("expired");
    expect(tokenStatus({ connected: true, hasToken: true, tokenExpiresAt: now + TOKEN_EXPIRING_MS }, now)).toBe("expiring");
    expect(tokenStatus({ connected: true, hasToken: true, tokenExpiresAt: now + TOKEN_EXPIRING_MS + 1 }, now)).toBe("active");
    expect(tokenStatus({ connected: true, hasToken: true }, now)).toBe("active");
  });
});

describe("resolveCredentials", () => {
  it("uses the stored token, refuses expired ones, falls back to env for legacy setups", () => {
    expect(resolveCredentials(row(), {})).toEqual({ ok: true, creds: { token: SECRET, userId: "178414" } });
    expect(resolveCredentials(row({ tokenExpiresAt: 5 }), {}, 10)).toMatchObject({ ok: false });
    expect(resolveCredentials(row({ accessToken: undefined, platformUserId: undefined }), {})).toMatchObject({ ok: false });
    expect(
      resolveCredentials(row({ accessToken: undefined, platformUserId: undefined }), {
        IG_ACCESS_TOKEN: "legacy",
        IG_USER_ID: "99",
      }),
    ).toEqual({ ok: true, creds: { token: "legacy", userId: "99" } });
  });
});
