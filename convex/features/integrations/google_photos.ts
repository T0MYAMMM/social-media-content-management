import { v } from "convex/values";
import { action, query, type ActionCtx } from "../../_generated/server";
import { internal } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import { requireRole, requireRoleInAction } from "../../lib/auth";
import { decryptToken, sealToken } from "../../lib/tokenCrypto";
import { isAllowedRedirect } from "../../lib/oauthCallback";
import {
  GOOGLE_KEY_REQUIRED_NOTICE,
  GOOGLE_NOT_CONFIGURED_NOTICE,
  GOOGLE_NOT_CONNECTED_NOTICE,
  GOOGLE_PICKER_NOT_READY_NOTICE,
  GOOGLE_PICKER_TIMEOUT_NOTICE,
  GOOGLE_RECONNECT_NOTICE,
  GoogleApiError,
  buildGoogleAuthorizeUrl,
  exchangeGoogleCode,
  googleFailureNotice,
  refreshGoogleToken,
  revokeGoogleToken,
  type GoogleApp,
} from "../../lib/googleOAuth";
import {
  MAX_PICK_ITEMS,
  createSession,
  deleteSession,
  getSession,
  importPicked,
  isValidSessionId,
  parseDuration,
} from "../../lib/googlePhotosPicker";

// Google Photos via the Photos Picker API, with a per-user OAuth connection.
// KEY-GUARDED: every action checks env at runtime and answers
// `{ ok:false, notice }` instead of throwing when something is missing.
//
// Flow (the client drives it):
//   1. authorizeUrl({ redirectUri, state }) -> Google consent URL. Google
//      redirects back to the shared OAuth callback route with ?code&state.
//   2. exchangeCode({ code, redirectUri }) stores the caller's tokens, sealed.
//   3. createPickerSession() -> open pickerUri; pollPickerSession() every
//      pollIntervalMs until ready (or timeoutMs passes).
//   4. importPickedMedia() copies the picked photos into Convex storage and
//      the gallery, then deletes the session. cancelPickerSession() drops it.
// Tokens never leave the server and are never logged.
//
// Env: GOOGLE_PHOTOS_CLIENT_ID, GOOGLE_PHOTOS_CLIENT_SECRET, TOKEN_ENCRYPTION_KEY.

type Notice = { ok: false; notice: string };

const REDIRECT_NOTICE = "Unexpected redirect URI. It must be this app's OAuth callback route.";
/** Refresh the access token when it expires within this window. */
const REFRESH_MARGIN_MS = 60_000;
/** Before an import the token must last longer: an import can run for minutes. */
const IMPORT_REFRESH_MARGIN_MS = 10 * 60_000;
const DEFAULT_POLL_MS = 5_000;
const DEFAULT_TIMEOUT_MS = 30 * 60_000;

function googleApp(): GoogleApp | null {
  const clientId = process.env.GOOGLE_PHOTOS_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_PHOTOS_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** The setup notice when the app or the encryption key is missing, else null. */
function setupNotice(): string | null {
  if (!googleApp()) return GOOGLE_NOT_CONFIGURED_NOTICE;
  if (!process.env.TOKEN_ENCRYPTION_KEY) return GOOGLE_KEY_REQUIRED_NOTICE;
  return null;
}

/**
 * A usable access token for the user's own connection: the stored one while it
 * has more than `minValidityMs` left (and `force` is not set), otherwise a
 * refreshed one, re-sealed and saved along with a rotated refresh token when
 * Google sends one. When Google answers invalid_grant the grant is gone, so
 * the connection row is deleted and myConnection reports it disconnected.
 */
export async function freshAccessToken(
  ctx: ActionCtx,
  userId: Id<"users">,
  opts: { minValidityMs?: number; force?: boolean } = {},
): Promise<{ ok: true; token: string } | Notice> {
  const notice = setupNotice();
  const app = googleApp();
  const key = process.env.TOKEN_ENCRYPTION_KEY;
  if (notice || !app || !key) return { ok: false, notice: notice ?? GOOGLE_NOT_CONFIGURED_NOTICE };
  const row = await ctx.runQuery(internal.googleConnections.getForUser, { userId });
  if (!row) return { ok: false, notice: GOOGLE_NOT_CONNECTED_NOTICE };

  try {
    const now = Date.now();
    const margin = opts.minValidityMs ?? REFRESH_MARGIN_MS;
    if (!opts.force && row.accessToken && (row.accessTokenExpiresAt ?? 0) - now > margin) {
      return { ok: true, token: await decryptToken(row.accessToken, key) };
    }
    const refreshToken = await decryptToken(row.refreshToken, key);
    const fresh = await refreshGoogleToken(fetch, { ...app, refreshToken }, now);
    await ctx.runMutation(internal.googleConnections.setAccessToken, {
      userId,
      expectedRefreshToken: row.refreshToken,
      accessToken: await sealToken(fresh.accessToken, process.env),
      accessTokenExpiresAt: fresh.accessTokenExpiresAt,
      refreshToken: fresh.refreshToken ? await sealToken(fresh.refreshToken, process.env) : undefined,
    });
    return { ok: true, token: fresh.accessToken };
  } catch (err) {
    if (err instanceof GoogleApiError && err.kind === "revoked") {
      await ctx.runMutation(internal.googleConnections.remove, { userId, expectedRefreshToken: row.refreshToken });
    }
    // A token that cannot be decrypted (key changed) also needs a reconnect.
    return { ok: false, notice: err instanceof GoogleApiError ? err.message : GOOGLE_RECONNECT_NOTICE };
  }
}

/** Google consent URL for the caller. */
export const authorizeUrl = action({
  args: { redirectUri: v.string(), state: v.string() },
  handler: async (ctx, { redirectUri, state }): Promise<{ ok: true; url: string } | Notice> => {
    await requireRoleInAction(ctx, "editor");
    const notice = setupNotice();
    const app = googleApp();
    if (notice || !app) return { ok: false, notice: notice ?? GOOGLE_NOT_CONFIGURED_NOTICE };
    if (!isAllowedRedirect(redirectUri)) return { ok: false, notice: REDIRECT_NOTICE };
    return { ok: true, url: buildGoogleAuthorizeUrl({ clientId: app.clientId, redirectUri, state }) };
  },
});

/** Swap the OAuth code for tokens and store them (sealed) as the caller's connection. */
export const exchangeCode = action({
  args: { code: v.string(), redirectUri: v.string() },
  handler: async (ctx, { code, redirectUri }): Promise<{ ok: true; connectedAt: number } | Notice> => {
    const me = await requireRoleInAction(ctx, "editor");
    const notice = setupNotice();
    const app = googleApp();
    if (notice || !app) return { ok: false, notice: notice ?? GOOGLE_NOT_CONFIGURED_NOTICE };
    if (!isAllowedRedirect(redirectUri)) return { ok: false, notice: REDIRECT_NOTICE };

    let tokens;
    try {
      tokens = await exchangeGoogleCode(fetch, { ...app, redirectUri, code });
    } catch (err) {
      return { ok: false, notice: googleFailureNotice(err) };
    }
    // An earlier connection is replaced, not revoked: revoking would also end
    // the grant the new tokens belong to.
    const connectedAt = await ctx.runMutation(internal.googleConnections.save, {
      userId: me.userId,
      refreshToken: await sealToken(tokens.refreshToken, process.env),
      accessToken: await sealToken(tokens.accessToken, process.env),
      accessTokenExpiresAt: tokens.accessTokenExpiresAt,
      scope: tokens.scope,
    });
    await ctx.runMutation(internal.audit.record, {
      actorId: me.userId,
      actorRole: me.role,
      action: "google.connect",
      targetType: "integration",
      targetLabel: "Google Photos",
    });
    return { ok: true, connectedAt };
  },
});

/** Revoke the caller's grant at Google (best effort) and delete the connection. */
export const disconnect = action({
  args: {},
  handler: async (ctx): Promise<{ ok: true }> => {
    const me = await requireRoleInAction(ctx, "editor");
    const row = await ctx.runQuery(internal.googleConnections.getForUser, { userId: me.userId });
    if (!row) return { ok: true };
    const key = process.env.TOKEN_ENCRYPTION_KEY;
    if (key) {
      try {
        await revokeGoogleToken(fetch, await decryptToken(row.refreshToken, key));
      } catch {
        console.warn("Could not revoke Google Photos access at Google; the connection is removed anyway.");
      }
    }
    await ctx.runMutation(internal.googleConnections.remove, { userId: me.userId });
    await ctx.runMutation(internal.audit.record, {
      actorId: me.userId,
      actorRole: me.role,
      action: "google.disconnect",
      targetType: "integration",
      targetLabel: "Google Photos",
    });
    return { ok: true };
  },
});

/** Start a Picker session (at most MAX_PICK_ITEMS photos). Open `pickerUri` for the user. */
export const createPickerSession = action({
  args: {},
  handler: async (
    ctx,
  ): Promise<{ ok: true; sessionId: string; pickerUri: string; pollIntervalMs: number; timeoutMs: number } | Notice> => {
    const me = await requireRoleInAction(ctx, "editor");
    const token = await freshAccessToken(ctx, me.userId);
    if (!token.ok) return token;
    try {
      const session = await createSession(fetch, token.token, MAX_PICK_ITEMS);
      return {
        ok: true,
        sessionId: session.id,
        pickerUri: session.pickerUri,
        pollIntervalMs: parseDuration(session.pollingConfig?.pollInterval) ?? DEFAULT_POLL_MS,
        timeoutMs: parseDuration(session.pollingConfig?.timeoutIn) ?? DEFAULT_TIMEOUT_MS,
      };
    } catch (err) {
      return { ok: false, notice: googleFailureNotice(err) };
    }
  },
});

/** Whether the user has finished picking. An expired or unknown session reads as timed out. */
export const pollPickerSession = action({
  args: { sessionId: v.string() },
  handler: async (ctx, { sessionId }): Promise<{ ok: true; ready: boolean } | Notice> => {
    const me = await requireRoleInAction(ctx, "editor");
    if (!isValidSessionId(sessionId)) return { ok: false, notice: GOOGLE_PICKER_TIMEOUT_NOTICE };
    const token = await freshAccessToken(ctx, me.userId);
    if (!token.ok) return token;
    try {
      const session = await getSession(fetch, token.token, sessionId);
      if (session.mediaItemsSet) return { ok: true, ready: true };
      const expires = session.expireTime ? Date.parse(session.expireTime) : NaN;
      if (Number.isFinite(expires) && expires <= Date.now()) return { ok: false, notice: GOOGLE_PICKER_TIMEOUT_NOTICE };
      return { ok: true, ready: false };
    } catch (err) {
      if (err instanceof GoogleApiError && err.kind === "not_found") {
        return { ok: false, notice: GOOGLE_PICKER_TIMEOUT_NOTICE };
      }
      return { ok: false, notice: googleFailureNotice(err) };
    }
  },
});

/** Drop a Picker session the user abandoned. Best effort; always ok. */
export const cancelPickerSession = action({
  args: { sessionId: v.string() },
  handler: async (ctx, { sessionId }): Promise<{ ok: true }> => {
    const me = await requireRoleInAction(ctx, "editor");
    if (!isValidSessionId(sessionId)) return { ok: true };
    const token = await freshAccessToken(ctx, me.userId);
    if (token.ok) await deleteSession(fetch, token.token, sessionId).catch(() => {});
    return { ok: true };
  },
});

/**
 * Copy the picked photos into the gallery (images only), then delete the
 * session. When Google refuses the token partway (after one refresh), the
 * photos imported so far are kept and `notice` says what happened.
 */
export const importPickedMedia = action({
  args: { sessionId: v.string() },
  handler: async (
    ctx,
    { sessionId },
  ): Promise<{ ok: true; imported: number; skippedVideos: number; skippedOther: number; notice?: string } | Notice> => {
    const me = await requireRoleInAction(ctx, "editor");
    if (!isValidSessionId(sessionId)) return { ok: false, notice: GOOGLE_PICKER_TIMEOUT_NOTICE };
    const token = await freshAccessToken(ctx, me.userId, { minValidityMs: IMPORT_REFRESH_MARGIN_MS });
    if (!token.ok) return token;

    let result;
    try {
      // Listing before the user is done fails; check first so the session survives.
      const session = await getSession(fetch, token.token, sessionId);
      if (!session.mediaItemsSet) return { ok: false, notice: GOOGLE_PICKER_NOT_READY_NOTICE };
      result = await importPicked(
        {
          fetch,
          store: (blob) => ctx.storage.store(blob),
          record: (asset) => ctx.runMutation(internal.googleConnections.insertImportedAsset, asset),
          discard: (storageId) => ctx.storage.delete(storageId),
          known: (externalIds) => ctx.runQuery(internal.googleConnections.existingExternalIds, { externalIds }),
          refresh: async () => {
            const next = await freshAccessToken(ctx, me.userId, { force: true });
            if (!next.ok) throw new GoogleApiError("auth", next.notice, { guidance: true });
            return next.token;
          },
        },
        token.token,
        sessionId,
      );
    } catch (err) {
      if (err instanceof GoogleApiError && err.kind === "not_found") {
        return { ok: false, notice: GOOGLE_PICKER_TIMEOUT_NOTICE };
      }
      return { ok: false, notice: googleFailureNotice(err) };
    }

    if (result.imported > 0) {
      await ctx.runMutation(internal.audit.record, {
        actorId: me.userId,
        actorRole: me.role,
        action: "media.import",
        targetType: "media",
        targetLabel: "Google Photos",
      });
    }
    return {
      ok: true,
      imported: result.imported,
      skippedVideos: result.skippedVideos,
      skippedOther: result.skippedOther,
      ...(result.notice ? { notice: result.notice } : {}),
    };
  },
});

/** Whether the caller has connected Google Photos. Never returns tokens. */
export const myConnection = query({
  args: {},
  handler: async (ctx): Promise<{ connected: boolean; connectedAt: number | null }> => {
    const me = await requireRole(ctx, "viewer");
    const row = await ctx.db
      .query("googleConnections")
      .withIndex("by_user", (q) => q.eq("userId", me.userId))
      .first();
    return { connected: row !== null, connectedAt: row?.connectedAt ?? null };
  },
});
