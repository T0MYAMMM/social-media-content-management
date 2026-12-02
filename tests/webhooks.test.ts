import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  MAX_ATTEMPTS,
  MAX_PAYLOAD_BYTES,
  RETRY_DELAYS_MS,
  WEBHOOK_URL_CREDENTIALS_MESSAGE,
  WEBHOOK_URL_HTTPS_MESSAGE,
  WEBHOOK_URL_INVALID_MESSAGE,
  WEBHOOK_URL_PRIVATE_MESSAGE,
  attemptError,
  buildBody,
  generateSecret,
  inboxEventData,
  isAllowLocalhost,
  nextRetryDelay,
  normaliseEvents,
  payloadSummary,
  postEventData,
  redact,
  secretHint,
  signBody,
  signatureHeader,
  snippet,
  urlLabel,
  validateWebhookUrl,
} from "../convex/lib/webhooks";

const message = (raw: string, allowLocalhost = false) => {
  const r = validateWebhookUrl(raw, allowLocalhost);
  return r.ok ? "ok" : r.message;
};

describe("validateWebhookUrl", () => {
  it("accepts public https URLs and drops the fragment", () => {
    expect(validateWebhookUrl("https://hooks.example.com/cadence?x=1#frag")).toEqual({
      ok: true,
      url: "https://hooks.example.com/cadence?x=1",
    });
    expect(message("https://8.8.8.8/hook")).toBe("ok");
    expect(message("https://[2606:4700::1111]/hook")).toBe("ok");
  });

  it("needs https", () => {
    expect(message("http://hooks.example.com/")).toBe(WEBHOOK_URL_HTTPS_MESSAGE);
    expect(message("ftp://hooks.example.com/")).toBe(WEBHOOK_URL_HTTPS_MESSAGE);
    expect(message("not a url")).toBe(WEBHOOK_URL_INVALID_MESSAGE);
    expect(message(`https://example.com/${"a".repeat(2100)}`)).toBe(WEBHOOK_URL_INVALID_MESSAGE);
  });

  it("rejects credentials in the URL", () => {
    expect(message("https://user:pass@hooks.example.com/")).toBe(WEBHOOK_URL_CREDENTIALS_MESSAGE);
    expect(message("https://token@hooks.example.com/")).toBe(WEBHOOK_URL_CREDENTIALS_MESSAGE);
  });

  it("rejects private, loopback and link-local addresses, including disguised ones", () => {
    for (const raw of [
      "https://localhost/",
      "https://app.localhost/",
      "https://printer.local/",
      "https://metadata.google.internal/",
      "https://127.0.0.1/",
      "https://127.1/", // parsed to 127.0.0.1
      "https://2130706433/", // decimal 127.0.0.1
      "https://0x7f000001/",
      "https://10.0.0.5/",
      "https://172.16.3.4/",
      "https://192.168.1.10/",
      "https://169.254.169.254/latest/meta-data",
      "https://100.64.0.1/",
      "https://0.0.0.0/",
      "https://[::1]/",
      "https://[fd00::1]/",
      "https://[fe80::1]/",
      "https://[::ffff:127.0.0.1]/",
      "https://[::ffff:a9fe:a9fe]/",
      "https://intranet/",
    ]) {
      expect(message(raw), raw).toBe(WEBHOOK_URL_PRIVATE_MESSAGE);
    }
  });

  it("allows only localhost and 127.0.0.1 with the dev flag", () => {
    expect(message("http://localhost:4000/hook", true)).toBe("ok");
    expect(message("http://127.0.0.1:4000/hook", true)).toBe("ok");
    expect(message("http://localhost:4000/hook")).toBe(WEBHOOK_URL_HTTPS_MESSAGE);
    expect(message("https://127.0.0.1/hook")).toBe(WEBHOOK_URL_PRIVATE_MESSAGE);
    expect(message("http://192.168.1.10/", true)).toBe(WEBHOOK_URL_HTTPS_MESSAGE);
    expect(message("https://10.0.0.1/", true)).toBe(WEBHOOK_URL_PRIVATE_MESSAGE);
    expect(message("http://user:pw@localhost/", true)).toBe(WEBHOOK_URL_CREDENTIALS_MESSAGE);
  });

  it("names endpoints in the audit log by host only", () => {
    expect(urlLabel("https://hooks.slack.com/services/T000/B000/secretpart?x=1")).toBe("hooks.slack.com");
    expect(urlLabel("http://127.0.0.1:4810/ok")).toBe("127.0.0.1:4810");
    expect(urlLabel("nope")).toBe("webhook");
  });

  it("reads the dev flag", () => {
    expect(isAllowLocalhost({})).toBe(false);
    expect(isAllowLocalhost({ WEBHOOKS_ALLOW_LOCALHOST: "true" })).toBe(true);
    expect(isAllowLocalhost({ WEBHOOKS_ALLOW_LOCALHOST: "1" })).toBe(true);
    expect(isAllowLocalhost({ WEBHOOKS_ALLOW_LOCALHOST: "no" })).toBe(false);
  });
});

describe("normaliseEvents", () => {
  it("keeps known events in catalogue order and rejects unknown or empty lists", () => {
    expect(normaliseEvents(["inbox.received", "post.published", "post.published"])).toEqual(["post.published", "inbox.received"]);
    expect(normaliseEvents([])).toBeNull();
    expect(normaliseEvents(["post.published", "post.deleted"])).toBeNull();
  });
});

describe("signing", () => {
  it("signs `${t}.${body}` with HMAC-SHA256 as a t=,v1= header", async () => {
    const secret = "whsec_test";
    const body = JSON.stringify({ id: "evt_1", type: "post.published" });
    const hex = await signBody(secret, 1_780_000_000, body);
    const expected = createHmac("sha256", secret).update(`1780000000.${body}`).digest("hex");
    expect(hex).toBe(expected);
    expect(signatureHeader(1_780_000_000, hex)).toBe(`t=1780000000,v1=${expected}`);
    expect(signatureHeader(1_780_000_000, hex)).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
  });

  it("makes random secrets and shows only their last characters", () => {
    const a = generateSecret();
    expect(a).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
    expect(generateSecret()).not.toBe(a);
    expect(secretHint(a)).toBe(`whsec_…${a.slice(-4)}`);
    expect(secretHint(a)).not.toContain(a.slice(6, 20));
  });
});

describe("retry schedule", () => {
  it("waits 1m, 5m, 30m, 2h, then gives up after the fifth attempt", () => {
    expect(RETRY_DELAYS_MS).toEqual([60_000, 300_000, 1_800_000, 7_200_000]);
    expect([1, 2, 3, 4].map(nextRetryDelay)).toEqual([60_000, 300_000, 1_800_000, 7_200_000]);
    expect(nextRetryDelay(5)).toBeNull();
    expect(nextRetryDelay(0)).toBeNull();
    expect(MAX_ATTEMPTS).toBe(5);
  });

  it("describes failed attempts briefly", () => {
    expect(attemptError(500)).toBe("HTTP 500");
    expect(attemptError(302)).toBe("Redirect (HTTP 302) not followed.");
    const abort = new Error("aborted");
    abort.name = "AbortError";
    expect(attemptError(null, abort)).toBe("No response within 10 seconds.");
    expect(attemptError(null, new Error("connect ECONNREFUSED"))).toBe("connect ECONNREFUSED");
    expect(snippet(`a\n  b ${"x".repeat(600)}`)).toHaveLength(500);
  });
});

describe("payloads", () => {
  const item = {
    _id: "post123",
    title: "Launch day",
    platform: "instagram",
    format: "feed",
    stage: "failed",
    caption: "Hello",
    scheduledAt: Date.UTC(2026, 11, 2, 9),
    lastError: "HTTP 500",
    attempts: 3,
    // Fields a caller might pass by mistake; none may reach the payload.
    accessToken: "EAAB-secret",
    accountId: "acc1",
  };

  it("sends allow-listed post fields only", () => {
    const data = postEventData(item);
    const body = buildBody("evt_1", "post.failed", Date.UTC(2026, 11, 2, 10), data);
    const parsed = JSON.parse(body);
    expect(parsed).toMatchObject({ id: "evt_1", type: "post.failed", createdAt: "2026-12-02T10:00:00.000Z" });
    expect(parsed.data.post).toMatchObject({ id: "post123", title: "Launch day", error: "HTTP 500", scheduledAt: "2026-12-02T09:00:00.000Z" });
    expect(body).not.toContain("EAAB-secret");
    expect(body).not.toContain("acc1");
  });

  it("strips secret-looking keys at any depth", () => {
    expect(redact({ a: 1, token: "x", nested: { apiKey: "y", list: [{ password: "z", ok: true }] }, sessionId: "s" })).toEqual({
      a: 1,
      nested: { list: [{ ok: true }] },
    });
  });

  it("cuts oversize bodies down to ids", () => {
    const big = { post: { id: "p1", caption: "x".repeat(MAX_PAYLOAD_BYTES) } };
    const body = buildBody("evt_2", "post.published", 0, big);
    expect(body.length).toBeLessThan(500);
    expect(JSON.parse(body).data).toEqual({ truncated: true, post: { id: "p1" } });
  });

  it("summarises inbox messages and posts for the deliveries list", () => {
    const data = inboxEventData({ _id: "m1", platform: "threads", type: "comment", author: "@ana", text: "Nice!", status: "unread", ts: 0 });
    expect(data.message).toMatchObject({ id: "m1", author: "@ana", receivedAt: "1970-01-01T00:00:00.000Z" });
    expect(payloadSummary(data)).toBe("@ana");
    expect(payloadSummary(postEventData(item))).toBe("Launch day");
    expect(payloadSummary({ message: "test" })).toBeNull();
  });
});
