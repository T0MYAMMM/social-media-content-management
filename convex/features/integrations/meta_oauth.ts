import { v } from "convex/values";
import { action } from "../../_generated/server";
import { internal } from "../../_generated/api";
import { requireRoleInAction } from "../../lib/auth";
import { MetaApiError } from "../../lib/metaGraph";
import {
  IG_NO_SELECTION_MESSAGE,
  IG_NOT_LINKED_MESSAGE,
  IG_PERMISSIONS_DECLINED_MESSAGE,
} from "../../lib/metaIgAccounts";
import { sealToken } from "../../lib/tokenCrypto";
import {
  buildAuthorizeUrl,
  connectInstagram,
  connectThreads,
  isAllowedRedirect,
  type ConnectResult,
} from "../../lib/metaOAuth";

// Meta OAuth — KEY-GUARDED. Never throws at import/build; every action checks
// env at runtime and degrades gracefully so the seeded sample data keeps the
// app usable when unconfigured.
//
// Flow (the console drives it, see app/dashboard/admin/oauth/callback):
//   1. authorizeUrl({ platform, accountId, redirectUri, state }) -> dialog URL;
//      the browser navigates there.
//   2. Meta/Threads redirects back to /dashboard/admin/oauth/callback?code&state.
//   3. exchangeCode() swaps the code for a long-lived token, resolves the
//      platform user id and persists both on the socialAccounts row.
//      The token is NEVER returned to the client or logged.
//
// Instagram uses Facebook Login (META_APP_ID / META_APP_SECRET). Threads is a
// SEPARATE app (THREADS_APP_ID / THREADS_APP_SECRET); see lib/metaOAuth.ts.

const PLATFORM = v.union(v.literal("instagram"), v.literal("threads"));
type Platform = "instagram" | "threads";

type AuthorizeResult =
  | { ok: true; url: string }
  | { ok: false; notice: string };

type ExchangeResult =
  | { ok: true; platform: Platform; handle?: string; expiresAt?: number }
  | { ok: false; notice: string };

function appCredentials(platform: Platform) {
  const id = platform === "instagram" ? process.env.META_APP_ID : process.env.THREADS_APP_ID;
  const secret = platform === "instagram" ? process.env.META_APP_SECRET : process.env.THREADS_APP_SECRET;
  return id && secret ? { appId: id, appSecret: secret } : null;
}

/** Connect failures that tell the user what to do; sent without the "Connection failed" prefix so the client can translate them. */
const GUIDANCE = new Set([IG_PERMISSIONS_DECLINED_MESSAGE, IG_NO_SELECTION_MESSAGE, IG_NOT_LINKED_MESSAGE]);

const notConfigured = (platform: Platform): string =>
  platform === "instagram"
    ? "Instagram not connected. Add META_APP_ID / META_APP_SECRET on the Convex deployment first."
    : "Threads not connected. Add THREADS_APP_ID / THREADS_APP_SECRET on the Convex deployment first.";

/** Build the OAuth dialog URL. Key-guarded; returns `{ ok:false, notice }` when unconfigured. */
export const authorizeUrl = action({
  args: { platform: PLATFORM, redirectUri: v.string(), state: v.string() },
  handler: async (ctx, { platform, redirectUri, state }): Promise<AuthorizeResult> => {
    await requireRoleInAction(ctx, "admin");
    const app = appCredentials(platform);
    if (!app) return { ok: false, notice: notConfigured(platform) };
    if (!isAllowedRedirect(redirectUri)) {
      return { ok: false, notice: "Unexpected redirect URI. It must be this app's OAuth callback route." };
    }
    return { ok: true, url: buildAuthorizeUrl(platform, { appId: app.appId, redirectUri, state }) };
  },
});

/** Exchange an OAuth `code`, then persist the long-lived token on the account. */
export const exchangeCode = action({
  args: {
    platform: PLATFORM,
    accountId: v.id("socialAccounts"),
    code: v.string(),
    redirectUri: v.string(),
  },
  handler: async (ctx, { platform, accountId, code, redirectUri }): Promise<ExchangeResult> => {
    const me = await requireRoleInAction(ctx, "admin");
    const app = appCredentials(platform);
    if (!app) return { ok: false, notice: notConfigured(platform) };
    if (!isAllowedRedirect(redirectUri)) {
      return { ok: false, notice: "Unexpected redirect URI. It must be this app's OAuth callback route." };
    }

    const account = await ctx.runQuery(internal.accounts.getInternal, { id: accountId });
    if (!account) return { ok: false, notice: "Account not found." };
    if (account.platform !== platform) {
      return { ok: false, notice: `That account is a ${account.platform} account, not ${platform}.` };
    }

    let result: ConnectResult;
    try {
      result =
        platform === "instagram"
          ? await connectInstagram(fetch, { ...app, redirectUri, code, handle: account.handle })
          : await connectThreads(fetch, { ...app, redirectUri, code });
    } catch (err) {
      // MetaApiError messages are already stripped of secrets.
      const msg = err instanceof MetaApiError ? err.message : "Unexpected error talking to Meta.";
      return { ok: false, notice: GUIDANCE.has(msg) ? msg : `Connection failed: ${msg}` };
    }

    await ctx.runMutation(internal.accounts.saveConnection, {
      id: accountId,
      // Encrypted at rest when TOKEN_ENCRYPTION_KEY is set (see lib/tokenCrypto.ts).
      accessToken: await sealToken(result.token, process.env),
      tokenExpiresAt: result.expiresAt,
      platformUserId: result.platformUserId,
      handle: result.username,
    });
    await ctx.runMutation(internal.audit.record, {
      actorId: me.userId,
      actorRole: me.role,
      action: "social.connect",
      targetType: "socialAccount",
      targetId: accountId,
      targetLabel: `${platform} @${result.username ?? account.handle}`,
    });
    return { ok: true, platform, handle: result.username, expiresAt: result.expiresAt };
  },
});
