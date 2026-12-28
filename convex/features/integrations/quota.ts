import { v } from "convex/values";
import { action } from "../../_generated/server";
import { internal } from "../../_generated/api";
import { requireRoleInAction } from "../../lib/auth";
import { resolveCredentials, type AccountRow } from "../../lib/accountTokens";
import { MetaApiError } from "../../lib/metaGraph";
import { fetchPublishQuota, type PublishQuota } from "../../lib/publishQuota";
import { openAccountForUse } from "../../lib/tokenCrypto";

/**
 * `not_connected`: no account with a usable token (the release flow says what
 * to do). `unavailable`: Meta did not answer with a quota.
 */
export type QuotaResult = { ok: true; quota: PublishQuota } | { ok: false; reason: "not_connected" | "unavailable" };

/**
 * Publishing quota of the account the next post on `platform` goes out from.
 * Informational: Studio shows it next to the release controls, and nothing is
 * blocked when it cannot be read.
 */
export const publishQuota = action({
  args: { platform: v.union(v.literal("instagram"), v.literal("threads")) },
  handler: async (ctx, { platform }): Promise<QuotaResult> => {
    await requireRoleInAction(ctx, "editor");
    const account = await ctx.runQuery(internal.accounts.getForPublish, { platform });
    if (!account) return { ok: false, reason: "not_connected" };
    const opened = await openAccountForUse(account, process.env, (u) =>
      ctx.runMutation(internal.accounts.setSealedToken, { id: account._id, ...u }),
    );
    if (!opened.ok) return { ok: false, reason: "not_connected" };
    const cred = resolveCredentials(opened.account as AccountRow, process.env);
    if (!cred.ok) return { ok: false, reason: "not_connected" };
    try {
      return { ok: true, quota: await fetchPublishQuota(fetch, platform, cred.creds) };
    } catch (err) {
      // The message is already redacted; the kind is enough to investigate.
      console.warn(`Could not read the ${platform} publishing quota: ${err instanceof MetaApiError ? err.kind : "unexpected"}`);
      return { ok: false, reason: "unavailable" };
    }
  },
});
