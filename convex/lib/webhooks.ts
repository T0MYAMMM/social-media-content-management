// Outgoing webhooks. Pure (no Convex imports), tested in tests/webhooks.test.ts.
//   validateWebhookUrl - where Cadence may send (https, no credentials, no
//                        private or local addresses)
//   signBody / signatureHeader - HMAC-SHA256 over `${timestamp}.${body}`
//   nextRetryDelay      - 1m, 5m, 30m, 2h, then give up
//   post/inbox payloads - allow-listed fields only, redacted, size-capped
//
// Limitation: only the URL is checked. A public host name that resolves to a
// private address (DNS rebinding) cannot be detected from Convex, which does
// not expose the resolved address. Keep admin+ as the only role that can add
// endpoints. To keep such a request blind, Cadence never stores or shows the
// reply body (status code and timing only), only talks to port 443, and
// treats any redirect as a failure without following it.

export const WEBHOOK_EVENTS = ["post.published", "post.failed", "post.scheduled", "inbox.received"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
/** Sent only by "Send test"; endpoints don't subscribe to it. */
export const TEST_EVENT = "webhook.test";

export const MAX_ENDPOINTS = 20;
export const MAX_URL_LENGTH = 2000;
export const MAX_DESCRIPTION_LENGTH = 200;
export const TIMEOUT_MS = 10_000;
/** Bodies over this are cut down to the post or message id. */
export const MAX_PAYLOAD_BYTES = 64 * 1024;
const MAX_SNIPPET_CHARS = 500;
const MAX_TEXT_CHARS = 2000;
/** Wait before attempt 2, 3, 4 and 5; after the 5th failure the delivery is failed. */
export const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3_600_000] as const;
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;
/** Failed attempts in a row after which an endpoint is shown as unhealthy. */
export const UNHEALTHY_AFTER = 5;
/** Failed attempts in a row after which an endpoint is turned off (test sends don't count). */
export const AUTO_PAUSE_AFTER = 20;
export const REDIRECTED_MESSAGE = "The reply came through a redirect, which is not followed.";
export const AUTO_PAUSE_REASON = `Turned off after ${AUTO_PAUSE_AFTER} failed attempts in a row.`;
export const DELIVERY_RETENTION_DAYS = 30;
export const SIGNATURE_HEADER = "X-Cadence-Signature";

export const WEBHOOK_URL_INVALID_MESSAGE = "Enter a full webhook URL.";
export const WEBHOOK_URL_HTTPS_MESSAGE = "Webhook URLs must start with https://.";
export const WEBHOOK_URL_CREDENTIALS_MESSAGE = "Remove the user name and password from the webhook URL.";
export const WEBHOOK_URL_PRIVATE_MESSAGE = "Webhook URLs can't point to a private or local address.";
export const WEBHOOK_URL_PORT_MESSAGE = "Webhook URLs must use the standard HTTPS port (443).";
export const WEBHOOK_EVENTS_REQUIRED_MESSAGE = "Pick at least one event.";
export const WEBHOOK_DESCRIPTION_LONG_MESSAGE = "Keep the description under 200 characters.";
export const WEBHOOK_LIMIT_MESSAGE = "You can add up to 20 webhooks.";
export const WEBHOOK_KEY_MISSING_MESSAGE = "Set TOKEN_ENCRYPTION_KEY on the server before adding webhooks.";
export const WEBHOOK_NOT_FOUND_MESSAGE = "Webhook not found.";
export const DELIVERY_NOT_FOUND_MESSAGE = "Delivery not found.";
export const DELIVERY_NOT_FAILED_MESSAGE = "Only failed deliveries can be sent again.";

// ---- URL safety ------------------------------------------------------------

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home.arpa", ".intranet"];
const DEV_HOSTS = new Set(["localhost", "127.0.0.1"]);

function ipv4Parts(host: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((n) => n <= 255) ? parts : null;
}

/** Loopback, private, link-local, CGNAT, multicast, reserved or "this network". */
export function isPrivateIPv4(host: string): boolean {
  const p = ipv4Parts(host);
  if (!p) return false;
  const [a, b] = p;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && p[2] === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

/** The eight 16-bit groups of an IPv6 literal (dotted IPv4 tail allowed), or null. */
export function ipv6Groups(host: string): number[] | null {
  let h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (!h.includes(":")) return null;
  const lastColon = h.lastIndexOf(":");
  const tail = h.slice(lastColon + 1);
  if (tail.includes(".")) {
    const p = ipv4Parts(tail);
    if (!p) return null;
    h = `${h.slice(0, lastColon + 1)}${((p[0] << 8) | p[1]).toString(16)}:${((p[2] << 8) | p[3]).toString(16)}`;
  }
  const halves = h.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 ? (halves[1] ? halves[1].split(":") : []) : null;
  if (rest !== null && head.length + rest.length > 7) return null;
  const groups = rest === null ? head : [...head, ...Array(8 - head.length - rest.length).fill("0"), ...rest];
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map((g) => parseInt(g, 16));
}

/**
 * For a bracketed or bare IPv6 literal: anything outside global unicast
 * (2000::/3, which leaves out loopback, unspecified, IPv4-compatible forms
 * such as ::7f00:1, NAT64 64:ff9b::/96, ULA, link-local and multicast), plus
 * the ranges inside it that tunnel to IPv4 (6to4 2002::/16, Teredo
 * 2001::/32) or are for documentation. An IPv4-mapped address (::ffff:a.b.c.d)
 * is judged by its IPv4 part; an unparseable literal counts as private.
 */
export function isPrivateIPv6(host: string): boolean {
  if (!host.includes(":")) return false;
  const g = ipv6Groups(host);
  if (!g) return true;
  const [a, b] = g;
  if (g.slice(0, 5).every((n) => n === 0) && g[5] === 0xffff) {
    return isPrivateIPv4([g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255].join("."));
  }
  if ((a & 0xe000) !== 0x2000) return true;
  if (a === 0x2002) return true; // 6to4
  if (a === 0x2001 && (b === 0 || b === 0x0db8)) return true; // Teredo, documentation
  return false;
}

export type UrlCheck = { ok: true; url: string } | { ok: false; message: string };

/**
 * Whether Cadence may deliver to `raw`: https on port 443 to a public host.
 * `allowLocalhost` (the WEBHOOKS_ALLOW_LOCALHOST dev flag) lets
 * http(s)://localhost and 127.0.0.1 on any port through for testing against a
 * local listener; nothing else private ever is.
 */
export function validateWebhookUrl(raw: unknown, allowLocalhost = false): UrlCheck {
  if (typeof raw !== "string" || !raw.trim() || raw.trim().length > MAX_URL_LENGTH) {
    return { ok: false, message: WEBHOOK_URL_INVALID_MESSAGE };
  }
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, message: WEBHOOK_URL_INVALID_MESSAGE };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, message: WEBHOOK_URL_HTTPS_MESSAGE };
  if (url.username || url.password) return { ok: false, message: WEBHOOK_URL_CREDENTIALS_MESSAGE };
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (allowLocalhost && DEV_HOSTS.has(host)) {
    url.hash = "";
    return { ok: true, url: url.toString() };
  }
  if (url.protocol !== "https:") return { ok: false, message: WEBHOOK_URL_HTTPS_MESSAGE };
  // URL drops the default port, so "" means 443.
  if (url.port !== "") return { ok: false, message: WEBHOOK_URL_PORT_MESSAGE };
  if (
    !host ||
    host === "localhost" ||
    BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s)) ||
    isPrivateIPv4(host) ||
    isPrivateIPv6(host)
  ) {
    return { ok: false, message: WEBHOOK_URL_PRIVATE_MESSAGE };
  }
  // A single-label name ("intranet") only resolves on a private network.
  if (!host.includes(".") && !host.includes(":")) return { ok: false, message: WEBHOOK_URL_PRIVATE_MESSAGE };
  url.hash = "";
  return { ok: true, url: url.toString() };
}

/**
 * How an endpoint is named in the audit log: its host only. Paths and query
 * strings often carry the receiver's own secret (Slack, Zapier), so they stay
 * out of the log.
 */
export function urlLabel(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "webhook";
  }
}

export function isWebhookEvent(value: unknown): value is WebhookEvent {
  return typeof value === "string" && (WEBHOOK_EVENTS as readonly string[]).includes(value);
}

/** The subscribed events, de-duplicated in catalogue order; null when none are valid. */
export function normaliseEvents(events: string[]): WebhookEvent[] | null {
  const picked = WEBHOOK_EVENTS.filter((e) => events.includes(e));
  return picked.length > 0 && picked.length === new Set(events).size ? picked : null;
}

export function isAllowLocalhost(env: Record<string, string | undefined>): boolean {
  const flag = env.WEBHOOKS_ALLOW_LOCALHOST?.trim().toLowerCase();
  return flag === "1" || flag === "true";
}

// ---- Secrets and signing -----------------------------------------------------

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A new signing secret (call from an action: mutations have seeded randomness). */
export function generateSecret(): string {
  return `whsec_${toBase64Url(crypto.getRandomValues(new Uint8Array(32)))}`;
}

/** What the UI may show after creation: the last four characters. */
export function secretHint(secret: string): string {
  return `whsec_…${secret.slice(-4)}`;
}

/** Hex HMAC-SHA256 of `${timestamp}.${body}`. */
export async function signBody(secret: string, timestamp: number, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(`${timestamp}.${body}`)));
}

/** `t=<unix seconds>,v1=<hex>`. */
export function signatureHeader(timestamp: number, signatureHex: string): string {
  return `t=${timestamp},v1=${signatureHex}`;
}

// ---- Retries -------------------------------------------------------------------

/** Delay before the next attempt after `attempts` failed ones, or null to give up. */
export function nextRetryDelay(attempts: number): number | null {
  return attempts >= 1 && attempts <= RETRY_DELAYS_MS.length ? RETRY_DELAYS_MS[attempts - 1] : null;
}

export function isSuccessStatus(status: number): boolean {
  return status >= 200 && status < 300;
}

export type EndpointHealth = { active: boolean; consecutiveFailures: number };
export type HealthPatch = {
  lastAttemptAt: number;
  lastSuccessAt?: number;
  consecutiveFailures: number;
  active?: false;
  pausedAt?: number;
  pausedReason?: string;
};

/**
 * The endpoint's health fields after one real (non-test) attempt. An active
 * endpoint that reaches AUTO_PAUSE_AFTER failures in a row is turned off
 * (`autoPaused`), which also stops its queued retries.
 */
export function healthAfterAttempt(
  e: EndpointHealth,
  ok: boolean,
  now: number,
): { patch: HealthPatch; autoPaused: boolean } {
  if (ok) return { patch: { lastAttemptAt: now, lastSuccessAt: now, consecutiveFailures: 0 }, autoPaused: false };
  const consecutiveFailures = e.consecutiveFailures + 1;
  if (e.active && consecutiveFailures >= AUTO_PAUSE_AFTER) {
    return {
      patch: { lastAttemptAt: now, consecutiveFailures, active: false, pausedAt: now, pausedReason: AUTO_PAUSE_REASON },
      autoPaused: true,
    };
  }
  return { patch: { lastAttemptAt: now, consecutiveFailures }, autoPaused: false };
}

/**
 * Whether a reply counts as delivered: a 2xx that came straight from the
 * endpoint. If the runtime followed a redirect despite `redirect: "manual"`
 * (`redirected`), the reply came from somewhere else and is a failure.
 */
export function attemptStatus(res: { status: number; redirected?: boolean }): { ok: boolean; error?: string } {
  if (res.redirected) return { ok: false, error: REDIRECTED_MESSAGE };
  return isSuccessStatus(res.status) ? { ok: true } : { ok: false, error: attemptError(res.status) };
}

/** Short, single-line error text from a failed attempt. */
export function attemptError(status: number | null, thrown?: unknown): string {
  if (status !== null) {
    if (status >= 300 && status < 400) return `Redirect (HTTP ${status}) not followed.`;
    return `HTTP ${status}`;
  }
  if (thrown instanceof Error && thrown.name === "AbortError") return `No response within ${TIMEOUT_MS / 1000} seconds.`;
  const text = thrown instanceof Error ? thrown.message : String(thrown ?? "Request failed.");
  return snippet(text, 200) || "Request failed.";
}

export function snippet(text: string, max = MAX_SNIPPET_CHARS): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

// ---- Payloads ------------------------------------------------------------------

const SECRET_KEY = /token|secret|password|passwd|api_?key|authorization|cookie|credential|session/i;

/** Drop secret-looking keys at any depth (defence in depth on top of the allow-lists). */
export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY.test(k) || v === undefined) continue;
      out[k] = redact(v);
    }
    return out;
  }
  return value;
}

const iso = (ms: number | undefined | null) => (typeof ms === "number" ? new Date(ms).toISOString() : null);
const cut = (s: string | undefined | null, max = MAX_TEXT_CHARS) =>
  typeof s === "string" ? (s.length > max ? `${s.slice(0, max - 1)}…` : s) : null;

export type PostLike = {
  _id: string;
  title: string;
  platform: string;
  format: string;
  stage: string;
  caption?: string;
  scheduledAt?: number;
  publishedAt?: number;
  permalink?: string;
  externalId?: string;
  lastError?: string;
  attempts?: number;
  failureAmbiguous?: boolean;
};

/** The fields a post event carries. Tokens and account data are never included. */
export function postEventData(item: PostLike) {
  return {
    post: {
      id: item._id,
      title: cut(item.title, 300),
      platform: item.platform,
      format: item.format,
      stage: item.stage,
      caption: cut(item.caption),
      scheduledAt: iso(item.scheduledAt),
      publishedAt: iso(item.publishedAt),
      permalink: item.permalink ?? null,
      platformPostId: item.externalId ?? null,
      error: cut(item.lastError, 500),
      attempts: item.attempts ?? 0,
      mayBeLive: item.failureAmbiguous ?? false,
    },
  };
}

export type InteractionLike = {
  _id: string;
  platform: string;
  type: string;
  author: string;
  text: string;
  status: string;
  sentiment?: string;
  ts: number;
};

export function inboxEventData(row: InteractionLike) {
  return {
    message: {
      id: row._id,
      platform: row.platform,
      type: row.type,
      author: cut(row.author, 200),
      text: cut(row.text),
      status: row.status,
      sentiment: row.sentiment ?? null,
      receivedAt: iso(row.ts),
    },
  };
}

export function testEventData() {
  return { message: "Test delivery from Cadence. If you can read this, the webhook works." };
}

/**
 * The JSON body for one event. Over MAX_PAYLOAD_BYTES the data is cut down to
 * its ids (`truncated: true`), so receivers can fetch the rest themselves.
 */
export function buildBody(eventId: string, type: string, createdAt: number, data: Record<string, unknown>): string {
  const envelope = (d: unknown) => JSON.stringify({ id: eventId, type, createdAt: new Date(createdAt).toISOString(), data: d });
  const body = envelope(redact(data));
  if (new TextEncoder().encode(body).length <= MAX_PAYLOAD_BYTES) return body;
  const ids: Record<string, unknown> = { truncated: true };
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === "object" && "id" in v) ids[k] = { id: (v as { id: unknown }).id };
  }
  return envelope(ids);
}

/** What the event was about, for the deliveries list: the post title or the message author. */
export function payloadSummary(data: Record<string, unknown>): string | null {
  const post = data.post as { title?: string | null } | undefined;
  if (post && typeof post === "object") return post.title ? snippet(post.title, 140) : null;
  const msg = data.message as { author?: string | null } | string | undefined;
  if (msg && typeof msg === "object") return msg.author ? snippet(msg.author, 140) : null;
  return null;
}
