import { v } from "convex/values";
import { action } from "../../_generated/server";
import { internal } from "../../_generated/api";
import { requireRoleInAction } from "../../lib/auth";
import { resolveCredentials, type AccountRow } from "../../lib/accountTokens";
import { MetaApiError } from "../../lib/metaGraph";
import { openAccountForUse } from "../../lib/tokenCrypto";
import { fetchInstagramSync } from "../../lib/instagramApi";
import { mapInstagram } from "../../lib/syncMap";

// Instagram sync — reads the Graph API with the token persisted by the OAuth
// flow (meta_oauth.ts) and writes real rows into analyticsSnapshots / postMetrics
// (analytics.saveSync, idempotent per account+day and per post).
//
// Legacy fallback: IG_ACCESS_TOKEN / IG_USER_ID env vars are still honoured when
// the account has no stored token. HTTP lives in lib/instagramApi.ts.

type SyncResult =
  | { ok: true; synced: { account: boolean; snapshots: number; posts: number } }
  | { ok: false; notice: string };

/** Sync a connected Instagram account. Returns `{ ok:false, notice }` when it has no usable token. */
export const syncInstagram = action({
  args: { accountId: v.id("socialAccounts") },
  handler: async (ctx, { accountId }): Promise<SyncResult> => {
    await requireRoleInAction(ctx, "editor");
    const account = await ctx.runQuery(internal.accounts.getInternal, { id: accountId });
    if (!account || account.platform !== "instagram") {
      return { ok: false, notice: "Instagram account not found." };
    }
    const opened = await openAccountForUse(account, process.env, (u) =>
      ctx.runMutation(internal.accounts.setSealedToken, { id: accountId, ...u }),
    );
    if (!opened.ok) return { ok: false, notice: opened.reason };
    const cred = resolveCredentials(opened.account as AccountRow, process.env);
    if (!cred.ok) return { ok: false, notice: cred.reason };

    // Any fetch error (auth, rate limit, ...) returns here, before saveSync /
    // patchStats run, so stored metrics are never replaced by zeros.
    let data;
    try {
      data = await fetchInstagramSync(fetch, cred.creds);
    } catch (err) {
      const msg = err instanceof MetaApiError ? err.message : "Unexpected error talking to Instagram.";
      return { ok: false, notice: `Instagram sync failed: ${msg}` };
    }

    const now = Date.now();
    const { snapshot, posts } = mapInstagram(data, now);
    const saved = await ctx.runMutation(internal.analytics.saveSync, {
      accountId,
      platform: "instagram",
      snapshot,
      posts,
    });
    await ctx.runMutation(internal.accounts.patchStats, {
      id: accountId,
      followers: data.profile.followers,
      following: data.profile.following,
      avatarUrl: data.profile.avatarUrl,
      handle: data.profile.username,
      lastSyncedAt: now,
    });
    return { ok: true, synced: { account: true, snapshots: saved.snapshots, posts: saved.posts } };
  },
});
