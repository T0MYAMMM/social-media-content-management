// Google Photos Picker API helpers. Plain functions taking `fetch` so they can
// be tested with a mock. Reference:
//   https://developers.google.com/photos/picker/reference/rest
//
// Flow: createSession -> the user picks in Google Photos (pickerUri) -> poll
// getSession until mediaItemsSet -> listMediaItems -> download each file
// (Bearer token on the baseUrl) -> deleteSession.

import type { FetchLike } from "./metaGraph";
import { GOOGLE_RECONNECT_NOTICE, GoogleApiError, googleCall, googleRequestFailed } from "./googleOAuth";

export const PICKER_BASE = "https://photospicker.googleapis.com/v1";

/** Most photos one pick may import. */
export const MAX_PICK_ITEMS = 25;
/** Largest downloaded file we keep. */
export const MAX_IMPORT_BYTES = 15 * 1024 * 1024;
/** Stop starting new downloads after this long (Convex actions stop at 10 minutes). */
export const IMPORT_TIME_BUDGET_MS = 8 * 60 * 1000;
/** Longest side requested from Google. */
export const DOWNLOAD_MAX_SIDE = 2048;
/** Most mediaItems pages read for one session (MAX_PICK_ITEMS fits in one). */
const MAX_LIST_PAGES = 20;

export type PickingSession = {
  id: string;
  pickerUri: string;
  pollingConfig?: { pollInterval?: string; timeoutIn?: string };
  expireTime?: string;
  pickingConfig?: { maxItemCount?: string };
  mediaItemsSet?: boolean;
};

export type PickedMediaItem = {
  id: string;
  createTime?: string;
  type?: "TYPE_UNSPECIFIED" | "PHOTO" | "VIDEO";
  mediaFile?: {
    baseUrl?: string;
    mimeType?: string;
    filename?: string;
    mediaFileMetadata?: { width?: number; height?: number };
  };
};

const bearer = (token: string): HeadersInit => ({ Authorization: `Bearer ${token}` });

/** Session ids come from the client: keep them to a plain identifier before they enter a URL. */
export function isValidSessionId(sessionId: string): boolean {
  return /^[A-Za-z0-9_-]{1,200}$/.test(sessionId);
}

function sessionUrl(sessionId: string): string {
  if (!isValidSessionId(sessionId)) throw new GoogleApiError("not_found", googleRequestFailed("bad session id"));
  return `${PICKER_BASE}/sessions/${encodeURIComponent(sessionId)}`;
}

/** Start a picking session limited to `maxItemCount` items. */
export async function createSession(fetchFn: FetchLike, token: string, maxItemCount: number): Promise<PickingSession> {
  const session = await googleCall<PickingSession>(fetchFn, `${PICKER_BASE}/sessions`, {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    // int64 fields travel as strings in Google's JSON.
    body: JSON.stringify({ pickingConfig: { maxItemCount: String(maxItemCount) } }),
  });
  if (!session.id || !session.pickerUri) {
    throw new GoogleApiError("invalid", googleRequestFailed("no picker session"));
  }
  return session;
}

export async function getSession(fetchFn: FetchLike, token: string, sessionId: string): Promise<PickingSession> {
  return await googleCall<PickingSession>(fetchFn, sessionUrl(sessionId), { headers: bearer(token) });
}

export async function deleteSession(fetchFn: FetchLike, token: string, sessionId: string): Promise<void> {
  await googleCall<unknown>(fetchFn, sessionUrl(sessionId), { method: "DELETE", headers: bearer(token) });
}

/** A protobuf Duration ("5s", "1.5s") in milliseconds, or null when it is not one. */
export function parseDuration(value: string | undefined): number | null {
  const m = /^(\d+(?:\.\d+)?)s$/.exec(value?.trim() ?? "");
  return m ? Math.round(Number(m[1]) * 1000) : null;
}

/** Every item the user picked in the session, following nextPageToken. */
export async function listMediaItems(fetchFn: FetchLike, token: string, sessionId: string): Promise<PickedMediaItem[]> {
  if (!isValidSessionId(sessionId)) throw new GoogleApiError("not_found", googleRequestFailed("bad session id"));
  const items: PickedMediaItem[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_LIST_PAGES; page++) {
    const q = new URLSearchParams({ sessionId, pageSize: "100" });
    if (pageToken) q.set("pageToken", pageToken);
    const res = await googleCall<{ mediaItems?: PickedMediaItem[]; nextPageToken?: string }>(
      fetchFn,
      `${PICKER_BASE}/mediaItems?${q.toString()}`,
      { headers: bearer(token) },
    );
    items.push(...(res.mediaItems ?? []));
    pageToken = res.nextPageToken;
    if (!pageToken) break;
  }
  return items;
}

/** Download URL for an item, capped at DOWNLOAD_MAX_SIDE on both sides. Fetch it with a Bearer token. */
export function downloadUrl(item: PickedMediaItem): string {
  return `${item.mediaFile?.baseUrl ?? ""}=w${DOWNLOAD_MAX_SIDE}-h${DOWNLOAD_MAX_SIDE}`;
}

/** Size after fitting (w, h) inside a max x max box; never upscales. Unknown sizes stay 0. */
export function scaledSize(width: number, height: number, max: number): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  const ratio = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

export const externalIdOf = (item: PickedMediaItem) => `gp:${item.id}`;

export type ImportedAsset<S> = { externalId: string; storageId: S; width: number; height: number };

export type ImportDeps<S, A> = {
  fetch: FetchLike;
  /** Keep the file; returns its storage id. */
  store: (blob: Blob) => Promise<S>;
  /** Save the media row; null when it already exists (the caller drops the stored file). */
  record: (asset: ImportedAsset<S>) => Promise<A | null>;
  /** Which of these external ids are already in the gallery. */
  known: (externalIds: string[]) => Promise<string[]>;
  now?: () => number;
};

export type ImportLimits = { maxItems: number; maxBytes: number; budgetMs: number };
export const DEFAULT_IMPORT_LIMITS: ImportLimits = {
  maxItems: MAX_PICK_ITEMS,
  maxBytes: MAX_IMPORT_BYTES,
  budgetMs: IMPORT_TIME_BUDGET_MS,
};

export type ImportResult<A> = { imported: number; assetIds: A[]; skippedVideos: number; skippedOther: number };

const isVideo = (item: PickedMediaItem) =>
  item.type === "VIDEO" || (item.mediaFile?.mimeType ?? "").startsWith("video/");

/** Download one picked photo; null when it is missing, too large or not an image. Auth errors throw. */
async function download(fetchFn: FetchLike, token: string, item: PickedMediaItem, maxBytes: number): Promise<Blob | null> {
  if (!item.mediaFile?.baseUrl) return null;
  let res: Response;
  try {
    res = await fetchFn(downloadUrl(item), { headers: bearer(token) });
  } catch {
    return null;
  }
  if (res.status === 401) {
    await res.body?.cancel().catch(() => {});
    throw new GoogleApiError("auth", GOOGLE_RECONNECT_NOTICE, { status: 401, guidance: true });
  }
  const declared = Number(res.headers.get("content-length") ?? "");
  if (!res.ok || (Number.isFinite(declared) && declared > maxBytes)) {
    await res.body?.cancel().catch(() => {});
    return null;
  }
  const blob = await res.blob();
  if (blob.size === 0 || blob.size > maxBytes) return null;
  const served = res.headers.get("content-type")?.split(";")[0].trim() ?? "";
  const type = served.startsWith("image/") ? served : (item.mediaFile.mimeType ?? "");
  if (!type.startsWith("image/")) return null;
  return blob.type === type ? blob : new Blob([blob], { type });
}

/**
 * Import the photos picked in a session: images only (videos, other types,
 * files over the size cap and photos already in the gallery are skipped), at
 * most `maxItems`, and no new download once the time budget is spent. The
 * session is always deleted afterwards, also when something throws.
 */
export async function importPicked<S, A>(
  deps: ImportDeps<S, A>,
  token: string,
  sessionId: string,
  limits: ImportLimits = DEFAULT_IMPORT_LIMITS,
): Promise<ImportResult<A>> {
  const now = deps.now ?? Date.now;
  const started = now();
  const result: ImportResult<A> = { imported: 0, assetIds: [], skippedVideos: 0, skippedOther: 0 };
  try {
    const items = await listMediaItems(deps.fetch, token, sessionId);
    const picked = items.slice(0, limits.maxItems);
    result.skippedOther += items.length - picked.length;
    const seen = new Set(await deps.known(picked.map(externalIdOf)));

    for (let i = 0; i < picked.length; i++) {
      if (now() - started > limits.budgetMs) {
        result.skippedOther += picked.length - i;
        break;
      }
      const item = picked[i];
      const externalId = externalIdOf(item);
      if (isVideo(item)) {
        result.skippedVideos++;
        continue;
      }
      if (!(item.mediaFile?.mimeType ?? "").startsWith("image/") || seen.has(externalId)) {
        result.skippedOther++;
        continue;
      }
      seen.add(externalId);
      const blob = await download(deps.fetch, token, item, limits.maxBytes);
      if (!blob) {
        result.skippedOther++;
        continue;
      }
      const meta = item.mediaFile?.mediaFileMetadata;
      const size = scaledSize(meta?.width ?? 0, meta?.height ?? 0, DOWNLOAD_MAX_SIDE);
      const storageId = await deps.store(blob);
      const assetId = await deps.record({ externalId, storageId, ...size });
      if (assetId === null) {
        result.skippedOther++;
        continue;
      }
      result.imported++;
      result.assetIds.push(assetId);
    }
    return result;
  } finally {
    await deleteSession(deps.fetch, token, sessionId).catch(() => {});
  }
}
