import { describe, expect, it } from "vitest";
import { publishToThreads } from "../convex/lib/threadsApi";
import { mockFetch, noSleep, path } from "./helpers";

const creds = { token: "TH_SECRET", userId: "9000" };
const poll = { sleep: noSleep, intervalMs: 0, maxPolls: 3 };

describe("publishToThreads", () => {
  it("publishes text: container -> poll -> threads_publish", async () => {
    const { fetchFn, calls } = mockFetch([
      { match: (c) => path(c).endsWith("/9000/threads"), replies: [{ body: { id: "TC1" } }] },
      { match: (c) => path(c).endsWith("/TC1"), replies: [{ body: { status: "FINISHED" } }] },
      { match: (c) => path(c).endsWith("/threads_publish"), replies: [{ body: { id: "T1" } }] },
      { match: (c) => path(c).endsWith("/T1"), replies: [{ body: { permalink: "https://threads.net/@me/post/1" } }] },
    ]);
    const res = await publishToThreads({ fetch: fetchFn, poll }, creds, { caption: "hi there", imageUrls: [] });
    expect(res).toEqual({ id: "T1", permalink: "https://threads.net/@me/post/1" });
    expect(calls[0].url).toContain("graph.threads.net");
    expect(calls[0].body?.get("media_type")).toBe("TEXT");
    expect(calls[0].body?.get("text")).toBe("hi there");
    expect(calls[0].url).not.toContain("TH_SECRET");
  });

  it("publishes an image post", async () => {
    const { fetchFn, calls } = mockFetch([
      { match: (c) => path(c).endsWith("/9000/threads"), replies: [{ body: { id: "TC2" } }] },
      { match: (c) => path(c).endsWith("/TC2"), replies: [{ body: { status: "FINISHED" } }] },
      { match: (c) => path(c).endsWith("/threads_publish"), replies: [{ body: { id: "T2" } }] },
      { match: (c) => path(c).endsWith("/T2"), replies: [{ body: {} }] },
    ]);
    const res = await publishToThreads({ fetch: fetchFn, poll }, creds, {
      caption: "look",
      imageUrls: ["https://cdn.example/a.jpg"],
    });
    expect(res.id).toBe("T2");
    expect(calls[0].body?.get("media_type")).toBe("IMAGE");
    expect(calls[0].body?.get("image_url")).toBe("https://cdn.example/a.jpg");
  });

  it("container ERROR is not retryable", async () => {
    const { fetchFn } = mockFetch([
      { match: (c) => path(c).endsWith("/9000/threads"), replies: [{ body: { id: "TC3" } }] },
      { match: (c) => path(c).endsWith("/TC3"), replies: [{ body: { status: "ERROR", error_message: "Image could not be fetched" } }] },
    ]);
    const err = await publishToThreads({ fetch: fetchFn, poll }, creds, {
      caption: "x",
      imageUrls: ["https://cdn.example/a.jpg"],
    }).catch((e) => e);
    expect(err.kind).toBe("container_error");
    expect(err.retryable).toBe(false);
    expect(err.message).toContain("Image could not be fetched");
  });

  it("rate-limit response is retryable", async () => {
    const { fetchFn } = mockFetch([
      { match: () => true, replies: [{ status: 429, body: { error: { message: "too many calls", code: 4 } } }] },
    ]);
    const err = await publishToThreads({ fetch: fetchFn, poll }, creds, { caption: "x", imageUrls: [] }).catch((e) => e);
    expect(err.kind).toBe("rate_limit");
    expect(err.retryable).toBe(true);
  });

  it("rejects over-long text and multi-image posts before calling the API", async () => {
    const { fetchFn, calls } = mockFetch([]);
    const long = await publishToThreads({ fetch: fetchFn, poll }, creds, { caption: "a".repeat(501), imageUrls: [] }).catch((e) => e);
    expect(long.kind).toBe("invalid");
    const multi = await publishToThreads({ fetch: fetchFn, poll }, creds, { caption: "x", imageUrls: ["a", "b"] }).catch((e) => e);
    expect(multi.kind).toBe("invalid");
    expect(calls).toHaveLength(0);
  });
});
