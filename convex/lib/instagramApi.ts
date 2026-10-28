// Instagram Graph API helpers (publishing + sync reads). Plain functions that
// take `fetch` as a parameter so they can be tested with a mock.
//
// Publishing: https://developers.facebook.com/docs/instagram-platform/content-publishing
//   1. POST /{ig-user-id}/media            -> container id
//   2. GET  /{container-id}?fields=status_code   (poll until FINISHED)
//   3. POST /{ig-user-id}/media_publish    -> media id
// Carousels: one child container per image (is_carousel_item=true), then a
// CAROUSEL container with children=id1,id2,... and the caption.

import {
  graphBase,
  MetaApiError,
  formPost,
  graphCall,
  waitForContainer,
  type FetchLike,
  type PollOptions,
} from "./metaGraph";

export const IG_CAPTION_LIMIT = 2200;
export const IG_CAROUSEL_MIN = 2;
export const IG_CAROUSEL_MAX = 10;

export type PublishInput = { caption: string; imageUrls: string[] };
export type PublishResult = { id: string; permalink?: string };
export type PublishDeps = { fetch: FetchLike; poll?: PollOptions };
export type IgCreds = { token: string; userId: string };

const STATUS_FIELDS = "status_code,status";

async function createContainer(
  fetchFn: FetchLike,
  creds: IgCreds,
  params: Record<string, string | undefined>,
): Promise<string> {
  const res = await graphCall<{ id?: string }>(
    fetchFn,
    `${graphBase()}/${creds.userId}/media`,
    formPost({ ...params, access_token: creds.token }),
  );
  if (!res.id) throw new MetaApiError("invalid", "Instagram did not return a media container id");
  return res.id;
}

/** Publish a single image or a carousel. Throws MetaApiError. */
export async function publishToInstagram(
  deps: PublishDeps,
  creds: IgCreds,
  input: PublishInput,
): Promise<PublishResult> {
  const { fetch: fetchFn, poll } = deps;
  const { imageUrls } = input;
  if (imageUrls.length === 0) {
    throw new MetaApiError("invalid", "Instagram posts need at least one image.");
  }
  if (input.caption.length > IG_CAPTION_LIMIT) {
    throw new MetaApiError("invalid", `Caption is over Instagram's ${IG_CAPTION_LIMIT}-character limit.`);
  }

  let containerId: string;
  if (imageUrls.length === 1) {
    containerId = await createContainer(fetchFn, creds, {
      image_url: imageUrls[0],
      caption: input.caption,
    });
  } else {
    if (imageUrls.length < IG_CAROUSEL_MIN || imageUrls.length > IG_CAROUSEL_MAX) {
      throw new MetaApiError("invalid", `Carousels need ${IG_CAROUSEL_MIN}-${IG_CAROUSEL_MAX} images.`);
    }
    const children: string[] = [];
    for (const url of imageUrls) {
      const child = await createContainer(fetchFn, creds, { image_url: url, is_carousel_item: "true" });
      await waitForContainer(fetchFn, graphBase(), child, creds.token, STATUS_FIELDS, poll);
      children.push(child);
    }
    containerId = await createContainer(fetchFn, creds, {
      media_type: "CAROUSEL",
      children: children.join(","),
      caption: input.caption,
    });
  }

  await waitForContainer(fetchFn, graphBase(), containerId, creds.token, STATUS_FIELDS, poll);

  // The publish call is the point of no return: a network error or 5xx here is
  // reported as `ambiguous` (never auto-retried) so we cannot double-post.
  const published = await graphCall<{ id?: string }>(
    fetchFn,
    `${graphBase()}/${creds.userId}/media_publish`,
    formPost({ creation_id: containerId, access_token: creds.token }),
    { mutating: true },
  );
  if (!published.id) throw new MetaApiError("ambiguous", "Instagram did not confirm the published media id");

  return { id: published.id, permalink: await fetchPermalink(fetchFn, graphBase(), published.id, creds.token) };
}

/** Best-effort permalink lookup; never fails the publish. */
export async function fetchPermalink(
  fetchFn: FetchLike,
  base: string,
  mediaId: string,
  token: string,
): Promise<string | undefined> {
  try {
    const q = new URLSearchParams({ fields: "permalink", access_token: token });
    const res = await graphCall<{ permalink?: string }>(fetchFn, `${base}/${mediaId}?${q.toString()}`, undefined);
    return res.permalink;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// Sync reads
// ---------------------------------------------------------------------------

export type IgSyncData = {
  profile: { followers: number; following: number; mediaCount: number; username?: string; avatarUrl?: string };
  /** Day-level account insights (views are stored as `impressions`; IG retired the impressions metric in v22). */
  insights: { reach: number; impressions: number; profileViews: number };
  media: {
    id: string;
    caption: string;
    thumbUrl: string;
    permalink?: string;
    ts: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    reach: number;
  }[];
};

type InsightRow = { name: string; values?: { value: number }[]; total_value?: { value: number } };

const insightValue = (rows: InsightRow[] | undefined, name: string): number => {
  const row = rows?.find((r) => r.name === name);
  return row?.total_value?.value ?? row?.values?.[row.values.length - 1]?.value ?? 0;
};

/** Read profile, day insights and recent media (with per-media insights, best effort). */
export async function fetchInstagramSync(
  fetchFn: FetchLike,
  creds: IgCreds,
  opts: { mediaLimit?: number } = {},
): Promise<IgSyncData> {
  const t = encodeURIComponent(creds.token);
  const profile = await graphCall<{
    followers_count?: number;
    follows_count?: number;
    media_count?: number;
    username?: string;
    profile_picture_url?: string;
  }>(
    fetchFn,
    `${graphBase()}/${creds.userId}?fields=followers_count,follows_count,media_count,username,profile_picture_url&access_token=${t}`,
    undefined,
  );

  // Insights are best-effort: a missing permission must not abort the sync.
  let insightRows: InsightRow[] = [];
  try {
    const res = await graphCall<{ data?: InsightRow[] }>(
      fetchFn,
      `${graphBase()}/${creds.userId}/insights?metric=reach,views,profile_views&period=day&metric_type=total_value&access_token=${t}`,
      undefined,
    );
    insightRows = res.data ?? [];
  } catch {
    insightRows = [];
  }

  const mediaRes = await graphCall<{
    data?: {
      id: string;
      caption?: string;
      media_url?: string;
      thumbnail_url?: string;
      like_count?: number;
      comments_count?: number;
      timestamp?: string;
      permalink?: string;
    }[];
  }>(
    fetchFn,
    `${graphBase()}/${creds.userId}/media?fields=id,caption,media_url,thumbnail_url,like_count,comments_count,timestamp,permalink&limit=${opts.mediaLimit ?? 25}&access_token=${t}`,
    undefined,
  );

  const media: IgSyncData["media"] = [];
  for (const m of mediaRes.data ?? []) {
    let rows: InsightRow[] = [];
    try {
      const ins = await graphCall<{ data?: InsightRow[] }>(
        fetchFn,
        `${graphBase()}/${m.id}/insights?metric=reach,saved,shares&access_token=${t}`,
        undefined,
      );
      rows = ins.data ?? [];
    } catch {
      rows = []; // e.g. media types that do not support insights
    }
    media.push({
      id: m.id,
      caption: m.caption ?? "",
      thumbUrl: m.thumbnail_url ?? m.media_url ?? "",
      permalink: m.permalink,
      ts: m.timestamp ? Date.parse(m.timestamp) || Date.now() : Date.now(),
      likes: m.like_count ?? 0,
      comments: m.comments_count ?? 0,
      shares: insightValue(rows, "shares"),
      saves: insightValue(rows, "saved"),
      reach: insightValue(rows, "reach"),
    });
  }

  return {
    profile: {
      followers: profile.followers_count ?? 0,
      following: profile.follows_count ?? 0,
      mediaCount: profile.media_count ?? 0,
      username: profile.username,
      avatarUrl: profile.profile_picture_url,
    },
    insights: {
      reach: insightValue(insightRows, "reach"),
      impressions: insightValue(insightRows, "views"),
      profileViews: insightValue(insightRows, "profile_views"),
    },
    media,
  };
}
