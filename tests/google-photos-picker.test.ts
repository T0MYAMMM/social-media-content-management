import { describe, expect, it } from "vitest";
import type { FetchLike } from "../convex/lib/metaGraph";
import { GoogleApiError } from "../convex/lib/googleOAuth";
import {
  DEFAULT_IMPORT_LIMITS,
  IMPORT_TIME_BUDGET_MS,
  createSession,
  downloadUrl,
  isAllowedMediaUrl,
  importPicked,
  listMediaItems,
  parseDuration,
  scaledSize,
  type ImportLimits,
  type PickedMediaItem,
} from "../convex/lib/googlePhotosPicker";

type Req = { url: string; method: string; headers: Headers; body?: string; signal?: AbortSignal | null };
type Handler = (req: Req) => Response | Promise<Response>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const image = (bytes: number, type = "image/jpeg") =>
  new Response(new Uint8Array(bytes), { status: 200, headers: { "Content-Type": type, "Content-Length": String(bytes) } });

/** Mock fetch that records every request and answers through `handler`. */
function fakeFetch(handler: Handler) {
  const calls: Req[] = [];
  const fetchFn: FetchLike = async (url, init) => {
    const req: Req = {
      url,
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? init.body : undefined,
      signal: init?.signal,
    };
    calls.push(req);
    return await handler(req);
  };
  return { fetchFn, calls };
}

const TOKEN = "ya29.access-token";
const SESSION = "session-1";
const PICKER = "https://photospicker.googleapis.com/v1";

const photo = (id: string, extra: Partial<PickedMediaItem["mediaFile"]> = {}): PickedMediaItem => ({
  id,
  type: "PHOTO",
  mediaFile: {
    baseUrl: `https://lh3.googleusercontent.com/${id}`,
    mimeType: "image/jpeg",
    filename: `${id}.jpg`,
    mediaFileMetadata: { width: 4032, height: 3024 },
    ...extra,
  },
});

/** Picker routes: one mediaItems page, downloads answered by `download`, DELETE recorded. */
function pickerFetch(items: PickedMediaItem[], download: Handler = () => image(1000)) {
  return fakeFetch((req) => {
    if (req.url.startsWith(`${PICKER}/mediaItems`)) return json({ mediaItems: items });
    if (req.url === `${PICKER}/sessions/${SESSION}` && req.method === "DELETE") return json({});
    if (req.url.startsWith("https://lh3.googleusercontent.com/")) return download(req);
    throw new Error(`Unmocked ${req.method} ${req.url}`);
  });
}

const limits = (over: Partial<ImportLimits> = {}): ImportLimits => ({
  maxItems: 25,
  maxBytes: 1_000,
  budgetMs: 60_000,
  requestTimeoutMs: 1_000,
  ...over,
});

function deps(fetchFn: FetchLike, opts: { known?: string[]; now?: () => number } = {}) {
  const stored: Blob[] = [];
  const discarded: string[] = [];
  const recorded: { externalId: string; storageId: string; width: number; height: number }[] = [];
  return {
    stored,
    recorded,
    discarded,
    deps: {
      fetch: fetchFn,
      store: async (blob: Blob) => {
        stored.push(blob);
        return `storage-${stored.length}`;
      },
      record: async (asset: (typeof recorded)[number]) => {
        recorded.push(asset);
        return `asset-${recorded.length}`;
      },
      discard: async (storageId: string) => {
        discarded.push(storageId);
      },
      known: async (ids: string[]) => ids.filter((id) => opts.known?.includes(id)),
      now: opts.now,
    },
  };
}

const deleted = (calls: Req[]) => calls.some((c) => c.method === "DELETE" && c.url === `${PICKER}/sessions/${SESSION}`);

describe("createSession", () => {
  it("sends maxItemCount as an int64 string with the Bearer token", async () => {
    const { fetchFn, calls } = fakeFetch(() =>
      json({ id: SESSION, pickerUri: "https://photos.google.com/picker/x", pollingConfig: { pollInterval: "5s", timeoutIn: "1800s" } }),
    );
    const session = await createSession(fetchFn, TOKEN, 25);
    expect(session.id).toBe(SESSION);
    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe(`${PICKER}/sessions`);
    expect(calls[0].headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(calls[0].body ?? "")).toEqual({ pickingConfig: { maxItemCount: "25" } });
  });
});

describe("parseDuration", () => {
  it("reads protobuf durations in milliseconds", () => {
    expect(parseDuration("5s")).toBe(5000);
    expect(parseDuration("1.5s")).toBe(1500);
    expect(parseDuration("1800s")).toBe(1_800_000);
    expect(parseDuration("5m")).toBeNull();
    expect(parseDuration("")).toBeNull();
    expect(parseDuration(undefined)).toBeNull();
  });
});

describe("listMediaItems", () => {
  it("follows nextPageToken with pageSize 100", async () => {
    const { fetchFn, calls } = fakeFetch((req) => {
      const q = new URL(req.url).searchParams;
      if (!q.get("pageToken")) return json({ mediaItems: [photo("a"), photo("b")], nextPageToken: "p2" });
      return json({ mediaItems: [photo("c")] });
    });
    const items = await listMediaItems(fetchFn, TOKEN, SESSION);
    expect(items.map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(calls).toHaveLength(2);
    const second = new URL(calls[1].url).searchParams;
    expect(second.get("sessionId")).toBe(SESSION);
    expect(second.get("pageSize")).toBe("100");
    expect(second.get("pageToken")).toBe("p2");
    expect(calls[1].headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it("refuses a session id that is not a plain identifier", async () => {
    const { fetchFn, calls } = fakeFetch(() => json({}));
    await expect(listMediaItems(fetchFn, TOKEN, "../sessions/x?y")).rejects.toBeInstanceOf(GoogleApiError);
    expect(calls).toHaveLength(0);
  });
});

describe("download helpers", () => {
  it("asks for at most 2048 px on each side", () => {
    expect(downloadUrl(photo("a"))).toBe("https://lh3.googleusercontent.com/a=w2048-h2048");
  });

  it("only allows https on Google's content hosts", () => {
    expect(isAllowedMediaUrl("https://lh3.googleusercontent.com/x")).toBe(true);
    expect(isAllowedMediaUrl("https://googleusercontent.com/x")).toBe(true);
    expect(isAllowedMediaUrl("http://lh3.googleusercontent.com/x")).toBe(false);
    expect(isAllowedMediaUrl("https://evil.example/x")).toBe(false);
    expect(isAllowedMediaUrl("https://googleusercontent.com.evil.example/x")).toBe(false);
    expect(isAllowedMediaUrl("https://evilgoogleusercontent.com/x")).toBe(false);
    expect(isAllowedMediaUrl("not a url")).toBe(false);
    expect(downloadUrl(photo("a", { baseUrl: "https://evil.example/a" }))).toBeNull();
  });

  it("leaves room for deleteSession inside the 10 minute action limit", () => {
    expect(IMPORT_TIME_BUDGET_MS).toBeLessThanOrEqual(6 * 60_000);
    expect(DEFAULT_IMPORT_LIMITS.requestTimeoutMs).toBe(30_000);
  });

  it("scales the stored size the same way and never upscales", () => {
    expect(scaledSize(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(scaledSize(1000, 3000, 2048)).toEqual({ width: 683, height: 2048 });
    expect(scaledSize(800, 600, 2048)).toEqual({ width: 800, height: 600 });
    expect(scaledSize(0, 600, 2048)).toEqual({ width: 0, height: 0 });
  });
});

describe("importPicked", () => {
  it("downloads with the Bearer token and records each photo", async () => {
    const { fetchFn, calls } = pickerFetch([photo("a"), photo("b")]);
    const d = deps(fetchFn);
    const res = await importPicked(d.deps, TOKEN, SESSION);
    expect(res).toEqual({ imported: 2, assetIds: ["asset-1", "asset-2"], skippedVideos: 0, skippedOther: 0 });
    const downloads = calls.filter((c) => c.url.startsWith("https://lh3.googleusercontent.com/"));
    expect(downloads.map((c) => c.url)).toEqual([
      "https://lh3.googleusercontent.com/a=w2048-h2048",
      "https://lh3.googleusercontent.com/b=w2048-h2048",
    ]);
    for (const c of downloads) expect(c.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(d.recorded[0]).toEqual({ externalId: "gp:a", storageId: "storage-1", width: 2048, height: 1536 });
    expect(d.stored[0].type).toBe("image/jpeg");
    expect(deleted(calls)).toBe(true);
  });

  it("skips videos, non-images, oversize files and photos already imported", async () => {
    const items: PickedMediaItem[] = [
      { ...photo("vid", { mimeType: "video/mp4" }), type: "VIDEO" },
      photo("pdf", { mimeType: "application/pdf" }),
      photo("big"),
      photo("old"),
      photo("ok"),
      photo("ok"), // picked twice: imported once
    ];
    const { fetchFn, calls } = pickerFetch(items, (req) => (req.url.includes("/big=") ? image(2_000) : image(100)));
    const d = deps(fetchFn, { known: ["gp:old"] });
    const res = await importPicked(d.deps, TOKEN, SESSION, limits());
    expect(res).toEqual({ imported: 1, assetIds: ["asset-1"], skippedVideos: 1, skippedOther: 4 });
    expect(d.recorded.map((a) => a.externalId)).toEqual(["gp:ok"]);
    // Neither the video, the PDF nor the known photo is downloaded.
    const downloaded = calls.filter((c) => c.url.startsWith("https://lh3")).map((c) => new URL(c.url).pathname);
    expect(downloaded).toEqual(["/big=w2048-h2048", "/ok=w2048-h2048"]);
  });

  it("skips a file whose size is only known after download", async () => {
    const { fetchFn } = pickerFetch([photo("a")], () => new Response(new Uint8Array(5_000), { headers: { "Content-Type": "image/png" } }));
    const d = deps(fetchFn);
    const res = await importPicked(d.deps, TOKEN, SESSION, limits());
    expect(res.imported).toBe(0);
    expect(res.skippedOther).toBe(1);
    expect(d.stored).toHaveLength(0);
  });

  it("imports at most maxItems", async () => {
    const { fetchFn } = pickerFetch([photo("a"), photo("b"), photo("c")]);
    const res = await importPicked(deps(fetchFn).deps, TOKEN, SESSION, limits({ maxItems: 2 }));
    expect(res.imported).toBe(2);
    expect(res.skippedOther).toBe(1);
  });

  it("deletes the session when the import fails", async () => {
    const { fetchFn, calls } = pickerFetch([photo("a")], () => new Response("", { status: 401 }));
    const err = await importPicked(deps(fetchFn).deps, TOKEN, SESSION, limits()).catch((e) => e);
    expect(err).toBeInstanceOf(GoogleApiError);
    expect(err.kind).toBe("auth");
    expect(deleted(calls)).toBe(true);
  });

  it("deletes the session when listing fails", async () => {
    const { fetchFn, calls } = fakeFetch((req) => {
      if (req.method === "DELETE") return json({});
      return json({ error: { code: 400, message: "not ready", status: "FAILED_PRECONDITION" } }, 400);
    });
    const err = await importPicked(deps(fetchFn).deps, TOKEN, SESSION).catch((e) => e);
    expect(err.kind).toBe("precondition");
    expect(deleted(calls)).toBe(true);
  });

  it("starts no new download once the time budget is spent", async () => {
    let clock = 0;
    const { fetchFn, calls } = pickerFetch([photo("a"), photo("b"), photo("c")], () => {
      clock += 400; // each download takes 400 ms
      return image(100);
    });
    const d = deps(fetchFn, { now: () => clock });
    const res = await importPicked(d.deps, TOKEN, SESSION, limits({ budgetMs: 500 }));
    expect(res.imported).toBe(2);
    expect(res.skippedOther).toBe(1);
    expect(calls.filter((c) => c.url.startsWith("https://lh3"))).toHaveLength(2);
    expect(deleted(calls)).toBe(true);
  });

  it("counts a row that already exists as skipped", async () => {
    const { fetchFn } = pickerFetch([photo("a")]);
    const d = deps(fetchFn);
    const res = await importPicked({ ...d.deps, record: async () => null }, TOKEN, SESSION);
    expect(res).toEqual({ imported: 0, assetIds: [], skippedVideos: 0, skippedOther: 1 });
  });

  it("never fetches a baseUrl off Google's hosts, so the token is not sent there", async () => {
    const { fetchFn, calls } = pickerFetch([photo("evil", { baseUrl: "https://evil.example/steal" }), photo("ok")]);
    const res = await importPicked(deps(fetchFn).deps, TOKEN, SESSION, limits());
    expect(res.imported).toBe(1);
    expect(res.skippedOther).toBe(1);
    expect(calls.some((c) => c.url.includes("evil.example"))).toBe(false);
  });

  it("stops reading a stream that passes the size cap", async () => {
    let pulled = 0;
    const endless = () =>
      new Response(
        new ReadableStream<Uint8Array>({
          pull(controller) {
            pulled++;
            controller.enqueue(new Uint8Array(400));
          },
        }),
        { headers: { "Content-Type": "image/jpeg" } }, // no Content-Length
      );
    const { fetchFn, calls } = pickerFetch([photo("a")], endless);
    const d = deps(fetchFn);
    const res = await importPicked(d.deps, TOKEN, SESSION, limits({ maxBytes: 1_000 }));
    expect(res).toMatchObject({ imported: 0, skippedOther: 1 });
    expect(d.stored).toHaveLength(0);
    expect(pulled).toBeLessThan(10);
    expect(deleted(calls)).toBe(true);
  });

  it("builds the stored blob from the streamed chunks", async () => {
    const chunked = () =>
      new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array(300));
            controller.enqueue(new Uint8Array(200));
            controller.close();
          },
        }),
        { headers: { "Content-Type": "image/png" } },
      );
    const { fetchFn } = pickerFetch([photo("a")], chunked);
    const d = deps(fetchFn);
    await importPicked(d.deps, TOKEN, SESSION, limits());
    expect(d.stored[0].size).toBe(500);
    expect(d.stored[0].type).toBe("image/png");
  });

  it("skips a download that hangs and still deletes the session", async () => {
    const { fetchFn, calls } = pickerFetch(
      [photo("slow"), photo("ok")],
      (req) =>
        req.url.includes("/slow=")
          ? new Promise<Response>((_resolve, reject) => {
              req.signal?.addEventListener("abort", () => reject(req.signal?.reason));
            })
          : image(100),
    );
    const res = await importPicked(deps(fetchFn).deps, TOKEN, SESSION, limits({ requestTimeoutMs: 20 }));
    expect(res).toMatchObject({ imported: 1, skippedOther: 1 });
    expect(deleted(calls)).toBe(true);
  });

  it("refreshes the token once on a 401 and retries with it", async () => {
    const { fetchFn, calls } = pickerFetch([photo("a"), photo("b")], (req) =>
      req.headers.get("authorization") === "Bearer new-token" ? image(100) : new Response("", { status: 401 }),
    );
    let refreshes = 0;
    const d = deps(fetchFn);
    const res = await importPicked(
      { ...d.deps, refresh: async () => (refreshes++, "new-token") },
      TOKEN,
      SESSION,
      limits(),
    );
    expect(res).toMatchObject({ imported: 2, skippedOther: 0 });
    expect(res.notice).toBeUndefined();
    expect(refreshes).toBe(1);
    const del = calls.find((c) => c.method === "DELETE");
    expect(del?.headers.get("authorization")).toBe("Bearer new-token");
  });

  it("keeps the photos imported before Google refused the token", async () => {
    let served = 0;
    const { fetchFn } = pickerFetch([photo("a"), photo("b"), photo("c")], () =>
      served++ === 0 ? image(100) : new Response("", { status: 401 }),
    );
    const d = deps(fetchFn);
    const res = await importPicked({ ...d.deps, refresh: async () => "still-bad" }, TOKEN, SESSION, limits());
    expect(res).toMatchObject({ imported: 1, skippedOther: 2 });
    expect(res.notice).toBe("Google request failed (HTTP 401).");
  });

  it("returns the refresh notice with partial results when the refresh fails", async () => {
    let served = 0;
    const { fetchFn } = pickerFetch([photo("a"), photo("b")], () =>
      served++ === 0 ? image(100) : new Response("", { status: 401 }),
    );
    const d = deps(fetchFn);
    const refresh = async (): Promise<string> => {
      throw new GoogleApiError("revoked", "Google Photos access has expired or was revoked. Connect Google Photos again.");
    };
    const res = await importPicked({ ...d.deps, refresh }, TOKEN, SESSION, limits());
    expect(res).toMatchObject({ imported: 1, skippedOther: 1 });
    expect(res.notice).toMatch(/Connect Google Photos again/);
  });

  it("drops the stored file when saving the row fails", async () => {
    const { fetchFn } = pickerFetch([photo("a"), photo("b")]);
    const d = deps(fetchFn);
    let n = 0;
    const record = async () => {
      if (n++ === 0) throw new Error("db down");
      return "asset-b";
    };
    const res = await importPicked({ ...d.deps, record }, TOKEN, SESSION, limits());
    expect(res).toMatchObject({ imported: 1, assetIds: ["asset-b"], skippedOther: 1 });
    expect(d.discarded).toEqual(["storage-1"]);
  });
});
