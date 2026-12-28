// Threads API helpers (publishing + sync reads). Plain functions that take
// `fetch` as a parameter so they can be tested with a mock.
//
// Publishing: https://developers.facebook.com/docs/threads/posts
//   1. POST /{threads-user-id}/threads  (media_type=TEXT|IMAGE)  -> container id
//   2. GET  /{container-id}?fields=status   (poll until FINISHED)
//   3. POST /{threads-user-id}/threads_publish  (creation_id)    -> thread id

import {
  threadsBase,
  MetaApiError,
  fetchInsightRows,
  formPost,
  graphCall,
  insightValue,
  waitForContainer,
  type FetchLike,
  type PollOptions,
} from "./metaGraph";
import { fetchPermalink, type PublishInput, type PublishResult } from "./instagramApi";
import { THREADS_TEXT_LIMIT, threadsTextLength } from "./postLimits";

export type ThreadsCreds = { token: string; userId: string };
export type ThreadsPublishInput = PublishInput;

/** Publish a text-only or single-image thread. Throws MetaApiError. */
export async function publishToThreads(
  deps: { fetch: FetchLike; poll?: PollOptions },
  creds: ThreadsCreds,
  input: ThreadsPublishInput,
): Promise<PublishResult> {
  const { fetch: fetchFn, poll } = deps;
  const text = input.caption.trim();
  if (input.imageUrls.length > 1) {
    throw new MetaApiError("invalid", "Threads publishing supports one image per post.");
  }
  if (!text && input.imageUrls.length === 0) {
    throw new MetaApiError("invalid", "A Threads post needs text or an image.");
  }
  if (threadsTextLength(text) > THREADS_TEXT_LIMIT) {
    throw new MetaApiError("invalid", `Text is over Threads' ${THREADS_TEXT_LIMIT}-character limit.`);
  }

  const image = input.imageUrls[0];
  const created = await graphCall<{ id?: string }>(
    fetchFn,
    `${threadsBase()}/${creds.userId}/threads`,
    formPost({
      media_type: image ? "IMAGE" : "TEXT",
      text: text || undefined,
      image_url: image,
      access_token: creds.token,
    }),
  );
  if (!created.id) throw new MetaApiError("invalid", "Threads did not return a container id");

  await waitForContainer(fetchFn, threadsBase(), created.id, creds.token, "status,error_message", poll);

  // Point of no return — see publishToInstagram.
  const published = await graphCall<{ id?: string }>(
    fetchFn,
    `${threadsBase()}/${creds.userId}/threads_publish`,
    formPost({ creation_id: created.id, access_token: creds.token }),
    { mutating: true },
  );
  if (!published.id) throw new MetaApiError("ambiguous", "Threads did not confirm the published thread id");

  return { id: published.id, permalink: await fetchPermalink(fetchFn, threadsBase(), published.id, creds.token) };
}

// ---------------------------------------------------------------------------
// Sync reads
// ---------------------------------------------------------------------------

export type ThreadsSyncData = {
  profile: { username?: string; avatarUrl?: string };
  account: { followers: number; views: number };
  threads: {
    id: string;
    text: string;
    permalink?: string;
    ts: number;
    likes: number;
    replies: number;
    reposts: number;
    quotes: number;
    views: number;
  }[];
};

/**
 * Read profile, account insights and recent threads with per-thread insights.
 * Same error rules as fetchInstagramSync: only #100 reads as empty.
 */
export async function fetchThreadsSync(
  fetchFn: FetchLike,
  creds: ThreadsCreds,
  opts: { limit?: number } = {},
): Promise<ThreadsSyncData> {
  const t = encodeURIComponent(creds.token);
  const me = await graphCall<{ username?: string; threads_profile_picture_url?: string }>(
    fetchFn,
    `${threadsBase()}/${creds.userId}?fields=id,username,threads_profile_picture_url&access_token=${t}`,
    undefined,
  );

  const accountRows = await fetchInsightRows(
    fetchFn,
    `${threadsBase()}/${creds.userId}/threads_insights?metric=followers_count,views&access_token=${t}`,
  );

  const list = await graphCall<{
    data?: { id: string; text?: string; permalink?: string; timestamp?: string }[];
  }>(
    fetchFn,
    `${threadsBase()}/${creds.userId}/threads?fields=id,text,permalink,timestamp,media_type&limit=${opts.limit ?? 25}&access_token=${t}`,
    undefined,
  );

  const threads: ThreadsSyncData["threads"] = [];
  for (const th of list.data ?? []) {
    const rows = await fetchInsightRows(
      fetchFn,
      `${threadsBase()}/${th.id}/insights?metric=views,likes,replies,reposts,quotes&access_token=${t}`,
    );
    threads.push({
      id: th.id,
      text: th.text ?? "",
      permalink: th.permalink,
      ts: th.timestamp ? Date.parse(th.timestamp) || Date.now() : Date.now(),
      likes: insightValue(rows, "likes"),
      replies: insightValue(rows, "replies"),
      reposts: insightValue(rows, "reposts"),
      quotes: insightValue(rows, "quotes"),
      views: insightValue(rows, "views"),
    });
  }

  return {
    profile: { username: me.username, avatarUrl: me.threads_profile_picture_url },
    account: { followers: insightValue(accountRows, "followers_count"), views: insightValue(accountRows, "views") },
    threads,
  };
}
