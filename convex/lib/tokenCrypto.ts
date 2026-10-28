// Encryption at rest for OAuth tokens stored on `socialAccounts`.
//
// AES-256-GCM via Web Crypto (available in the Convex runtime and Node).
// Stored format: `v1:<iv base64>:<ciphertext base64>` (ciphertext includes the
// GCM tag). The key is TOKEN_ENCRYPTION_KEY: base64 of 32 random bytes, e.g.
//   openssl rand -base64 32
//
// Backwards compatible: with no key configured tokens stay plaintext (one-time
// warning); plaintext tokens are recognised by the missing `v1:` prefix and are
// re-encrypted the next time they are used or written.

const PREFIX = "v1:";
const IV_BYTES = 12;

export class TokenCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TokenCryptoError";
  }
}

const toB64 = (bytes: Uint8Array): string => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};

const fromB64 = (b64: string): Uint8Array => {
  try {
    const s = atob(b64);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  } catch {
    throw new TokenCryptoError("Stored token is malformed.");
  }
};

async function importKey(keyB64: string): Promise<CryptoKey> {
  let raw: Uint8Array;
  try {
    raw = fromB64(keyB64.trim());
  } catch {
    throw new TokenCryptoError("TOKEN_ENCRYPTION_KEY must be base64 of exactly 32 bytes.");
  }
  if (raw.length !== 32) throw new TokenCryptoError("TOKEN_ENCRYPTION_KEY must be base64 of exactly 32 bytes.");
  return await crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** True when the value is in the `v1:` encrypted format. */
export function isEncryptedToken(stored: string): boolean {
  return stored.startsWith(PREFIX);
}

/** Encrypt a token. Output: `v1:<iv>:<ciphertext>` (base64 parts). */
export async function encryptToken(plain: string, keyB64: string): Promise<string> {
  const key = await importKey(keyB64);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    new TextEncoder().encode(plain),
  );
  return `${PREFIX}${toB64(iv)}:${toB64(new Uint8Array(ct))}`;
}

/** Decrypt a `v1:` token. Throws TokenCryptoError on a wrong key or tampered/malformed data. */
export async function decryptToken(stored: string, keyB64: string): Promise<string> {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "v1") throw new TokenCryptoError("Stored token is malformed.");
  const key = await importKey(keyB64);
  try {
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromB64(parts[1]) as BufferSource },
      key,
      fromB64(parts[2]) as BufferSource,
    );
    return new TextDecoder().decode(pt);
  } catch (e) {
    if (e instanceof TokenCryptoError) throw e;
    throw new TokenCryptoError("Stored token could not be decrypted (wrong TOKEN_ENCRYPTION_KEY?).");
  }
}

let warned = false;
function warnOnce(): void {
  if (warned) return;
  warned = true;
  console.warn(
    "TOKEN_ENCRYPTION_KEY is not set — social account tokens are stored in plaintext. Generate one with `openssl rand -base64 32`.",
  );
}

/** Test hook: re-arm the one-time warning. */
export function resetTokenCryptoWarning(): void {
  warned = false;
}

type Env = Record<string, string | undefined>;

/** Value to store for a fresh token: encrypted when a key is configured, else plaintext (with a one-time warning). */
export async function sealToken(plain: string, env: Env): Promise<string> {
  const key = env.TOKEN_ENCRYPTION_KEY;
  if (!key) {
    warnOnce();
    return plain;
  }
  return await encryptToken(plain, key);
}

type WithToken = { accessToken?: string };

export type UnsealResult<T extends WithToken> =
  | {
      ok: true;
      /** The row with `accessToken` in plaintext, for API calls only. Never persist or return it. */
      account: T;
      /** Set when the stored token was plaintext and a key is configured: persist this in its place. */
      upgrade?: { from: string; to: string };
    }
  | { ok: false; reason: string };

/** Decrypt an account's token for use inside an internal publish/sync path. */
export async function unsealAccount<T extends WithToken>(account: T, env: Env): Promise<UnsealResult<T>> {
  const stored = account.accessToken;
  if (!stored) return { ok: true, account };
  const key = env.TOKEN_ENCRYPTION_KEY;
  try {
    if (isEncryptedToken(stored)) {
      if (!key) {
        return { ok: false, reason: "Stored token is encrypted but TOKEN_ENCRYPTION_KEY is not set — restore the key or reconnect the account." };
      }
      return { ok: true, account: { ...account, accessToken: await decryptToken(stored, key) } };
    }
    if (!key) {
      warnOnce();
      return { ok: true, account };
    }
    return { ok: true, account, upgrade: { from: stored, to: await encryptToken(stored, key) } };
  } catch (e) {
    const msg = e instanceof TokenCryptoError ? e.message : "Stored token could not be read.";
    return { ok: false, reason: `${msg} Reconnect the account.` };
  }
}

/**
 * unsealAccount + transparent upgrade: when a plaintext token is found and a key
 * is configured, `persist` stores the encrypted form. A failed upgrade never
 * blocks the caller (the plaintext token still works).
 */
export async function openAccountForUse<T extends WithToken>(
  account: T,
  env: Env,
  persist: (upgrade: { from: string; to: string }) => Promise<unknown>,
): Promise<UnsealResult<T>> {
  const res = await unsealAccount(account, env);
  if (res.ok && res.upgrade) {
    try {
      await persist(res.upgrade);
    } catch {
      console.warn("Could not re-encrypt a stored token; will retry on next use.");
    }
  }
  return res;
}
