import { graphBase, graphCall, MetaApiError, threadsBase, type FetchLike } from "./metaGraph";
import type { PostPlatform } from "./postLimits";

// How many posts an account may still publish through the API. The limit is
// read from Meta, not hard-coded: its docs disagree on Instagram's (50 or 100).
//   https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit
//   https://developers.facebook.com/docs/threads/troubleshooting#retrieve-publishing-quota-limit

export type PublishQuota = { used: number; total: number; durationSec: number };

const DAY_SEC = 86_400;

type QuotaBody = { data?: { quota_usage?: number; config?: { quota_total?: number; quota_duration?: number } }[] };

const isCount = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

/** Posts used and allowed in the current window. Throws MetaApiError when Meta refuses or answers something else. */
export async function fetchPublishQuota(
  fetchFn: FetchLike,
  platform: PostPlatform,
  creds: { token: string; userId: string },
): Promise<PublishQuota> {
  const edge =
    platform === "instagram"
      ? `${graphBase()}/${creds.userId}/content_publishing_limit`
      : `${threadsBase()}/${creds.userId}/threads_publishing_limit`;
  const body = await graphCall<QuotaBody>(
    fetchFn,
    `${edge}?fields=quota_usage,config&access_token=${encodeURIComponent(creds.token)}`,
    undefined,
  );
  const row = body?.data?.[0];
  const used = row?.quota_usage;
  const total = row?.config?.quota_total;
  if (!isCount(used) || !isCount(total) || total === 0) {
    throw new MetaApiError("invalid", "The platform did not return a publishing limit.");
  }
  const duration = row?.config?.quota_duration;
  return { used, total, durationSec: isCount(duration) && duration > 0 ? duration : DAY_SEC };
}
