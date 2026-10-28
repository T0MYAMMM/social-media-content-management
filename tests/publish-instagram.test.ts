import { describe, expect, it } from "vitest";
import { publishToInstagram } from "../convex/lib/instagramApi";
import { MetaApiError } from "../convex/lib/metaGraph";
import { mockFetch, noSleep, path } from "./helpers";

const creds = { token: "TOKEN_SECRET", userId: "17841400000000" };
const poll = { sleep: noSleep, intervalMs: 0, maxPolls: 3 };

describe("publishToInstagram", () => {
  it("publishes a single image: container -> poll -> media_publish -> permalink", async () => {
    const { fetchFn, calls } = mockFetch([
      { match: (c) => path(c).endsWith("/17841400000000/media"), replies: [{ body: { id: "C1" } }] },
      {
        match: (c) => path(c).endsWith("/C1"),
        replies: [{ body: { status_code: "IN_PROGRESS" } }, { body: { status_code: "FINISHED" } }],
      },
      { match: (c) => path(c).endsWith("/media_publish"), replies: [{ body: { id: "M1" } }] },
      { match: (c) => path(c).endsWith("/M1"), replies: [{ body: { permalink: "https://instagram.com/p/abc" } }] },
    ]);
    const res = await publishToInstagram({ fetch: fetchFn, poll }, creds, {
      caption: "hello",
      imageUrls: ["https://cdn.example/a.jpg"],
    });
    expect(res).toEqual({ id: "M1", permalink: "https://instagram.com/p/abc" });

    const create = calls[0];
    expect(create.method).toBe("POST");
    expect(create.body?.get("image_url")).toBe("https://cdn.example/a.jpg");
    expect(create.body?.get("caption")).toBe("hello");
    // token travels in the POST body, not the URL
    expect(create.url).not.toContain("TOKEN_SECRET");
    const publish = calls.find((c) => path(c).endsWith("/media_publish"))!;
    expect(publish.body?.get("creation_id")).toBe("C1");
  });

  it("publishes a carousel via child containers", async () => {
    const { fetchFn, calls } = mockFetch([
      {
        match: (c) => path(c).endsWith("/media") && c.body?.get("is_carousel_item") === "true",
        replies: [{ body: { id: "K1" } }, { body: { id: "K2" } }],
      },
      {
        match: (c) => path(c).endsWith("/media") && c.body?.get("media_type") === "CAROUSEL",
        replies: [{ body: { id: "PARENT" } }],
      },
      { match: (c) => /\/(K1|K2|PARENT)$/.test(path(c)), replies: [{ body: { status_code: "FINISHED" } }] },
      { match: (c) => path(c).endsWith("/media_publish"), replies: [{ body: { id: "M2" } }] },
      { match: (c) => path(c).endsWith("/M2"), replies: [{ body: {} }] },
    ]);
    const res = await publishToInstagram({ fetch: fetchFn, poll }, creds, {
      caption: "swipe",
      imageUrls: ["https://cdn.example/1.jpg", "https://cdn.example/2.jpg"],
    });
    expect(res.id).toBe("M2");
    const parent = calls.find((c) => c.body?.get("media_type") === "CAROUSEL")!;
    expect(parent.body?.get("children")).toBe("K1,K2");
    expect(parent.body?.get("caption")).toBe("swipe");
  });

  it("surfaces a container ERROR as a non-retryable container_error and never publishes", async () => {
    const { fetchFn, calls } = mockFetch([
      { match: (c) => path(c).endsWith("/media"), replies: [{ body: { id: "C9" } }] },
      { match: (c) => path(c).endsWith("/C9"), replies: [{ body: { status_code: "ERROR", status: "Error: bad aspect ratio" } }] },
    ]);
    const err = await publishToInstagram({ fetch: fetchFn, poll }, creds, {
      caption: "x",
      imageUrls: ["https://cdn.example/a.jpg"],
    }).catch((e) => e);
    expect(err).toBeInstanceOf(MetaApiError);
    expect(err.kind).toBe("container_error");
    expect(err.retryable).toBe(false);
    expect(err.message).toContain("bad aspect ratio");
    expect(calls.some((c) => path(c).endsWith("/media_publish"))).toBe(false);
  });

  it("treats a rate-limit response as retryable", async () => {
    const { fetchFn } = mockFetch([
      {
        match: (c) => path(c).endsWith("/media"),
        replies: [{ status: 400, body: { error: { message: "Application request limit reached", code: 4 } } }],
      },
    ]);
    const err = await publishToInstagram({ fetch: fetchFn, poll }, creds, {
      caption: "x",
      imageUrls: ["https://cdn.example/a.jpg"],
    }).catch((e) => e);
    expect(err.kind).toBe("rate_limit");
    expect(err.retryable).toBe(true);
  });

  it("also treats HTTP 429 as rate limited", async () => {
    const { fetchFn } = mockFetch([{ match: () => true, replies: [{ status: 429, body: {} }] }]);
    const err = await publishToInstagram({ fetch: fetchFn, poll }, creds, {
      caption: "x",
      imageUrls: ["https://cdn.example/a.jpg"],
    }).catch((e) => e);
    expect(err.kind).toBe("rate_limit");
  });

  it("an expired token (code 190) is an auth error and not retryable", async () => {
    const { fetchFn } = mockFetch([
      { match: () => true, replies: [{ status: 400, body: { error: { message: "Error validating access token", code: 190 } } }] },
    ]);
    const err = await publishToInstagram({ fetch: fetchFn, poll }, creds, {
      caption: "x",
      imageUrls: ["https://cdn.example/a.jpg"],
    }).catch((e) => e);
    expect(err.kind).toBe("auth");
    expect(err.retryable).toBe(false);
  });

  it("a 5xx or network error on media_publish is ambiguous (never retried, to avoid double posts)", async () => {
    for (const reply of [{ status: 503, body: {} }, new Error("socket hang up")]) {
      const { fetchFn } = mockFetch([
        { match: (c) => path(c).endsWith("/media"), replies: [{ body: { id: "C1" } }] },
        { match: (c) => path(c).endsWith("/C1"), replies: [{ body: { status_code: "FINISHED" } }] },
        { match: (c) => path(c).endsWith("/media_publish"), replies: [reply] },
      ]);
      const err = await publishToInstagram({ fetch: fetchFn, poll }, creds, {
        caption: "x",
        imageUrls: ["https://cdn.example/a.jpg"],
      }).catch((e) => e);
      expect(err.kind).toBe("ambiguous");
      expect(err.retryable).toBe(false);
    }
  });

  it("a 5xx while creating the container is transient (retryable)", async () => {
    const { fetchFn } = mockFetch([{ match: () => true, replies: [{ status: 502, body: {} }] }]);
    const err = await publishToInstagram({ fetch: fetchFn, poll }, creds, {
      caption: "x",
      imageUrls: ["https://cdn.example/a.jpg"],
    }).catch((e) => e);
    expect(err.kind).toBe("transient");
    expect(err.retryable).toBe(true);
  });

  it("times out as transient when the container never finishes", async () => {
    const { fetchFn } = mockFetch([
      { match: (c) => path(c).endsWith("/media"), replies: [{ body: { id: "C1" } }] },
      { match: (c) => path(c).endsWith("/C1"), replies: [{ body: { status_code: "IN_PROGRESS" } }] },
    ]);
    const err = await publishToInstagram({ fetch: fetchFn, poll }, creds, {
      caption: "x",
      imageUrls: ["https://cdn.example/a.jpg"],
    }).catch((e) => e);
    expect(err.kind).toBe("transient");
  });

  it("rejects missing images and never leaks the token in error text", async () => {
    const { fetchFn } = mockFetch([]);
    const err = await publishToInstagram({ fetch: fetchFn, poll }, creds, { caption: "x", imageUrls: [] }).catch((e) => e);
    expect(err.kind).toBe("invalid");

    const leaky = mockFetch([
      { match: () => true, replies: [new Error("failed https://x?access_token=TOKEN_SECRET&a=1")] },
    ]);
    const err2 = await publishToInstagram({ fetch: leaky.fetchFn, poll }, creds, {
      caption: "x",
      imageUrls: ["https://cdn.example/a.jpg"],
    }).catch((e) => e);
    expect(err2.message).not.toContain("TOKEN_SECRET");
  });
});
