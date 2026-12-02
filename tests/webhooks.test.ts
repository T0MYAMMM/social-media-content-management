import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  AUTO_PAUSE_AFTER,
  AUTO_PAUSE_REASON,
  MAX_ATTEMPTS,
  MAX_PAYLOAD_BYTES,
  RETRY_DELAYS_MS,
  WEBHOOK_URL_CREDENTIALS_MESSAGE,
  WEBHOOK_URL_HTTPS_MESSAGE,
  WEBHOOK_URL_INVALID_MESSAGE,
  REDIRECTED_MESSAGE,
  WEBHOOK_URL_PORT_MESSAGE,
  WEBHOOK_URL_PRIVATE_MESSAGE,
  attemptError,
  attemptStatus,
  buildBody,
  generateSecret,
  healthAfterAttempt,
  inboxEventData,
  ipv6Groups,
  isAllowLocalhost,
  isPrivateIPv6,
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

  it("rejects IPv6 forms that reach IPv4 or local networks", () => {
    for (const raw of [
      "https://[::]/",
      "https://[::127.0.0.1]/", // IPv4-compatible, parsed to ::7f00:1
      "https://[::7f00:1]/",
      "https://[::a9fe:a9fe]/",
      "https://[64:ff9b::7f00:1]/", // NAT64
      "https://[64:ff9b::808:808]/",
      "https://[64:ff9b:1::1]/",
      "https://[2002:7f00:1::1]/", // 6to4
      "https://[2001:0:4136:e378::1]/", // Teredo
      "https://[2001:db8::1]/",
      "https://[ff02::1]/",
      "https://[::ffff:0:7f00:1]/",
      "https://[100::1]/",
    ]) {
      expect(message(raw), raw).toBe(WEBHOOK_URL_PRIVATE_MESSAGE);
    }
    expect(message("https://[2a00:1450:4001::200e]/hook")).toBe("ok");
    expect(message("https://[::ffff:8.8.8.8]/hook")).toBe("ok");
  });

  it("only talks to port 443", () => {
    expect(message("https://hooks.example.com:443/x")).toBe("ok");
    expect(message("https://hooks.example.com:8443/x")).toBe(WEBHOOK_URL_PORT_MESSAGE);
    expect(message("https://hooks.example.com:22/x")).toBe(WEBHOOK_URL_PORT_MESSAGE);
    expect(message("https://8.8.8.8:6379/")).toBe(WEBHOOK_URL_PORT_MESSAGE);
    expect(message("http://localhost:4000/hook", true)).toBe("ok");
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

describe("ipv6Groups / isPrivateIPv6", () => {
  it("expands compressed forms and dotted tails", () => {
    expect(ipv6Groups("[::1]")).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    expect(ipv6Groups("::ffff:1.2.3.4")).toEqual([0, 0, 0, 0, 0, 0xffff, 0x0102, 0x0304]);
    expect(ipv6Groups("2001:db8:0:0:0:0:0:1")).toEqual([0x2001, 0xdb8, 0, 0, 0, 0, 0, 1]);
    expect(ipv6Groups("1::2::3")).toBeNull();
    expect(ipv6Groups("::g")).toBeNull();
    expect(ipv6Groups("example.com")).toBeNull();
  });

  it("treats an unparseable literal as private and a host name as not IPv6", () => {
    expect(isPrivateIPv6("[1::2::3]")).toBe(true);
    expect(isPrivateIPv6("hooks.example.com")).toBe(false);
    expect(isPrivateIPv6("[2606:4700::1111]")).toBe(false);
  });
});

describe("attemptStatus", () => {
  it("counts a direct 2xx as delivered and anything else as failed", () => {
    expect(attemptStatus({ status: 204 })).toEqual({ ok: true });
    expect(attemptStatus({ status: 500 })).toEqual({ ok: false, error: "HTTP 500" });
    expect(attemptStatus({ status: 302 })).toEqual({ ok: false, error: attemptError(302) });
  });

  it("fails a reply that came through a followed redirect, whatever its status", () => {
    expect(attemptStatus({ status: 200, redirected: true })).toEqual({ ok: false, error: REDIRECTED_MESSAGE });
  });
});

describe("healthAfterAttempt", () => {
  const NOW = 1_800_000_000_000;

  it("resets the streak on success", () => {
    expect(healthAfterAttempt({ active: true, consecutiveFailures: 7 }, true, NOW)).toEqual({
      patch: { lastAttemptAt: NOW, lastSuccessAt: NOW, consecutiveFailures: 0 },
      autoPaused: false,
    });
  });

  it("turns an active endpoint off when the streak reaches the limit", () => {
    expect(healthAfterAttempt({ active: true, consecutiveFailures: AUTO_PAUSE_AFTER - 2 }, false, NOW)).toEqual({
      patch: { lastAttemptAt: NOW, consecutiveFailures: AUTO_PAUSE_AFTER - 1 },
      autoPaused: false,
    });
    expect(healthAfterAttempt({ active: true, consecutiveFailures: AUTO_PAUSE_AFTER - 1 }, false, NOW)).toEqual({
      patch: {
        lastAttemptAt: NOW,
        consecutiveFailures: AUTO_PAUSE_AFTER,
        active: false,
        pausedAt: NOW,
        pausedReason: AUTO_PAUSE_REASON,
      },
      autoPaused: true,
    });
  });

  it("does not pause an endpoint that is already off", () => {
    expect(healthAfterAttempt({ active: false, consecutiveFailures: AUTO_PAUSE_AFTER + 3 }, false, NOW)).toEqual({
      patch: { lastAttemptAt: NOW, consecutiveFailures: AUTO_PAUSE_AFTER + 4 },
      autoPaused: false,
    });
  });
});
