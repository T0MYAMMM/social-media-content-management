// Pure mappers from fetched platform data to rows for the analytics tables.

import type { IgSyncData } from "./instagramApi";
import type { ThreadsSyncData } from "./threadsApi";

export type SnapshotRow = {
  date: number; // YYYYMMDD (UTC)
  followers: number;
  reach: number;
  impressions: number;
  engagement: number; // basis points x1000 (4200 = 4.2%)
  profileViews: number;
};

export type PostMetricRow = {
  externalId: string;
  caption: string;
  thumbUrl: string;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  reach: number;
  ts: number;
};

/** YYYYMMDD in UTC — the key that makes snapshots idempotent per day. */
export function ymd(ms: number): number {
  const d = new Date(ms);
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}

/** Average per-post interactions / followers, scaled so 4.2% == 4200. */
export function engagementX1000(
  posts: { likes: number; comments: number; shares: number; saves: number }[],
  followers: number,
): number {
  if (posts.length === 0 || followers <= 0) return 0;
  const total = posts.reduce((a, p) => a + p.likes + p.comments + p.shares + p.saves, 0);
  return Math.round((total / posts.length / followers) * 100_000);
}

export function mapInstagram(data: IgSyncData, now: number): { snapshot: SnapshotRow; posts: PostMetricRow[] } {
  const posts: PostMetricRow[] = data.media.map((m) => ({
    externalId: m.id,
    caption: m.caption,
    thumbUrl: m.thumbUrl,
    likes: m.likes,
    comments: m.comments,
    shares: m.shares,
    saves: m.saves,
    reach: m.reach,
    ts: m.ts,
  }));
  return {
    snapshot: {
      date: ymd(now),
      followers: data.profile.followers,
      reach: data.insights.reach,
      impressions: data.insights.impressions,
      engagement: engagementX1000(posts, data.profile.followers),
      profileViews: data.insights.profileViews,
    },
    posts,
  };
}

export function mapThreads(data: ThreadsSyncData, now: number): { snapshot: SnapshotRow; posts: PostMetricRow[] } {
  const posts: PostMetricRow[] = data.threads.map((t) => ({
    externalId: t.id,
    caption: t.text,
    thumbUrl: "",
    likes: t.likes,
    comments: t.replies,
    shares: t.reposts + t.quotes,
    saves: 0,
    reach: t.views,
    ts: t.ts,
  }));
  return {
    snapshot: {
      date: ymd(now),
      followers: data.account.followers,
      reach: data.account.views,
      impressions: data.account.views,
      engagement: engagementX1000(posts, data.account.followers),
      profileViews: 0,
    },
    posts,
  };
}
