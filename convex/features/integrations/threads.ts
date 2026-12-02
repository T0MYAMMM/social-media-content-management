import { v } from "convex/values";
import { action } from "../../_generated/server";
import { internal } from "../../_generated/api";
import { requireRoleInAction } from "../../lib/auth";
import { resolveCredentials, type AccountRow } from "../../lib/accountTokens";
import { MetaApiError } from "../../lib/metaGraph";
import { openAccountForUse } from "../../lib/tokenCrypto";
import { fetchThreadsSync } from "../../lib/threadsApi";
import { mapThreads } from "../../lib/syncMap";

// Threads sync — mirrors instagram.ts against graph.threads.net (a SEPARATE app
// and token). Writes analyticsSnapshots / postMetrics via analytics.saveSync.
// HTTP lives in lib/threadsApi.ts. Legacy THREADS_ACCESS_TOKEN env is still a
// fallback when the account has no stored token.

type SyncResult =
  | { ok: true; synced: { account: boolean; snapshots: number; threads: number } }
  | { ok: false; notice: string };

/** Sync a connected Threads account. Returns `{ ok:false, notice }` when it has no usable token. */
export const syncThreads = action({
  args: { accountId: v.id("socialAccounts") },
  handler: async (ctx, { accountId }): Promise<SyncResult> => {
    await requireRoleInAction(ctx, "editor");
    const account = await ctx.runQuery(internal.accounts.getInternal, { id: accountId });
    if (!account || account.platform !== "threads") {
      return { ok: false, notice: "Threads account not found." };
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
      data = await fetchThreadsSync(fetch, cred.creds);
    } catch (err) {
      const msg = err instanceof MetaApiError ? err.message : "Unexpected error talking to Threads.";
      return { ok: false, notice: `Threads sync failed: ${msg}` };
    }

    const now = Date.now();
    const { snapshot, posts } = mapThreads(data, now);
    const saved = await ctx.runMutation(internal.analytics.saveSync, {
      accountId,
      platform: "threads",
      snapshot,
      posts,
    });
    await ctx.runMutation(internal.accounts.patchStats, {
      id: accountId,
      followers: data.account.followers || account.followers,
      avatarUrl: data.profile.avatarUrl,
      handle: data.profile.username,
      lastSyncedAt: now,
    });
    return { ok: true, synced: { account: true, snapshots: saved.snapshots, threads: saved.posts } };
  },
});
