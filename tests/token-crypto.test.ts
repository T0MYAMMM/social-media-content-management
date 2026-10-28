import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  TokenCryptoError,
  decryptToken,
  encryptToken,
  isEncryptedToken,
  resetTokenCryptoWarning,
  sealToken,
  unsealAccount,
} from "../convex/lib/tokenCrypto";

const keyA = Buffer.alloc(32, 7).toString("base64");
const keyB = Buffer.alloc(32, 9).toString("base64");
const TOKEN = "EAAG-super-secret-long-lived-token";

describe("tokenCrypto", () => {
  beforeEach(() => resetTokenCryptoWarning());

  it("round-trips and uses the v1:<iv>:<ct> format without leaking the plaintext", async () => {
    const enc = await encryptToken(TOKEN, keyA);
    expect(enc).toMatch(/^v1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
    expect(enc).not.toContain(TOKEN);
    expect(isEncryptedToken(enc)).toBe(true);
    expect(await decryptToken(enc, keyA)).toBe(TOKEN);
  });

  it("uses a fresh IV each time", async () => {
    expect(await encryptToken(TOKEN, keyA)).not.toBe(await encryptToken(TOKEN, keyA));
  });

  it("fails with the wrong key and on tampering", async () => {
    const enc = await encryptToken(TOKEN, keyA);
    await expect(decryptToken(enc, keyB)).rejects.toBeInstanceOf(TokenCryptoError);
    const [v, iv, ct] = enc.split(":");
    const flipped = `${v}:${iv}:${Buffer.from(Buffer.from(ct, "base64").map((b, i) => (i === 0 ? b ^ 1 : b))).toString("base64")}`;
    await expect(decryptToken(flipped, keyA)).rejects.toBeInstanceOf(TokenCryptoError);
    await expect(decryptToken("v1:bad", keyA)).rejects.toBeInstanceOf(TokenCryptoError);
  });

  it("rejects keys that are not 32 bytes", async () => {
    await expect(encryptToken(TOKEN, Buffer.alloc(16).toString("base64"))).rejects.toThrow(/32 bytes/);
    await expect(encryptToken(TOKEN, "not base64 !!")).rejects.toThrow(/32 bytes/);
  });

  it("sealToken stores plaintext with a single warning when no key is set", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await sealToken(TOKEN, {})).toBe(TOKEN);
    expect(await sealToken(TOKEN, {})).toBe(TOKEN);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).not.toContain(TOKEN);
    warn.mockRestore();
  });

  it("sealToken encrypts when a key is set", async () => {
    const sealed = await sealToken(TOKEN, { TOKEN_ENCRYPTION_KEY: keyA });
    expect(isEncryptedToken(sealed)).toBe(true);
  });

  it("unsealAccount decrypts, and offers an upgrade for legacy plaintext when a key is set", async () => {
    const env = { TOKEN_ENCRYPTION_KEY: keyA };
    const enc = await sealToken(TOKEN, env);
    const a = await unsealAccount({ accessToken: enc }, env);
    expect(a).toMatchObject({ ok: true, account: { accessToken: TOKEN } });
    expect(a.ok && a.upgrade).toBeUndefined();

    const legacy = await unsealAccount({ accessToken: TOKEN }, env);
    expect(legacy.ok && legacy.account.accessToken).toBe(TOKEN);
    expect(legacy.ok && legacy.upgrade?.from).toBe(TOKEN);
    expect(await decryptToken((legacy.ok && legacy.upgrade?.to) || "", keyA)).toBe(TOKEN);
  });

  it("unsealAccount keeps plaintext working without a key, and reports unreadable tokens without leaking", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await unsealAccount({ accessToken: TOKEN }, {})).toMatchObject({ ok: true, account: { accessToken: TOKEN } });
    warn.mockRestore();

    const enc = await sealToken(TOKEN, { TOKEN_ENCRYPTION_KEY: keyA });
    const wrong = await unsealAccount({ accessToken: enc }, { TOKEN_ENCRYPTION_KEY: keyB });
    expect(wrong.ok).toBe(false);
    const nokey = await unsealAccount({ accessToken: enc }, {});
    expect(nokey.ok).toBe(false);
    expect(JSON.stringify([wrong, nokey])).not.toContain(TOKEN);
    expect(await unsealAccount({}, {})).toEqual({ ok: true, account: {} });
  });
});
