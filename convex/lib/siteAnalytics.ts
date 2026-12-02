// First-party analytics for the public marketing site. Pure (no Convex
// imports), tested in tests/site-analytics.test.ts.
//
// Privacy: no cookies, no IP, no user agent. The browser sends a random
// session id kept in sessionStorage (one per tab and day), the path without
// its query string, the referrer's host and a coarse device class. Bots are
// skipped in the browser (isBotUserAgent); the server never sees the UA.

// ---- What may be recorded --------------------------------------------------

/**
 * Public pages that are counted. Anything else (admin, login, setup, unknown
 * paths) is rejected, so the "top pages" list cannot be filled with junk.
 * Add a route here when the public site grows a page.
 */
export const PUBLIC_SITE_PATHS: readonly string[] = ["/"];
/** Prefixes for public sections with many pages (none yet), e.g. "/blog/". */
export const PUBLIC_SITE_PREFIXES: readonly string[] = [];
const BLOCKED_PREFIXES = ["/dashboard", "/admin", "/login", "/setup", "/api", "/_next"];

/** The marketing site's call-to-action buttons that may be counted. */
export const CTA_IDS = ["hero", "pricing", "final", "integrations"] as const;
export type CtaId = (typeof CTA_IDS)[number];

export const DEVICES = ["mobile", "tablet", "desktop"] as const;
export type Device = (typeof DEVICES)[number];

export const MAX_PATH_LENGTH = 200;
const MAX_HOST_LENGTH = 100;
const SESSION_ID = /^[A-Za-z0-9_-]{8,64}$/;

// ---- Limits ----------------------------------------------------------------

/** Events one session may send per minute / per day before they are dropped. */
export const SESSION_EVENTS_PER_MINUTE = 20;
export const SESSION_EVENTS_PER_DAY = 300;

// Site-wide limits. Session ids are chosen by the browser, so a script can
// rotate them to dodge the per-session limit; these bound what it can do:
// - events per UTC hour (a flood blanks at most the rest of that hour, not
//   the day),
// - new sessions per minute,
// - new referrer hosts per hour and per day (later hosts count as "other").
//
// The counters are split over COUNTER_SHARDS rows (picked by session id) so
// concurrent page views rarely write the same row; each shard enforces its
// share of a limit. Totals are therefore approximate: a limit can trip a
// little early when traffic is uneven across shards.
export const COUNTER_SHARDS = 8;
export const EVENTS_PER_HOUR = 4_800;
export const NEW_SESSIONS_PER_MINUTE = 120;
export const NEW_REFERRERS_PER_HOUR = 24;
/** Distinct referrer hosts kept per day; later ones are counted as "other". */
export const REFERRER_HOSTS_PER_DAY = 200;
export const OTHER_REFERRER = "other";

const perShard = (total: number): number => Math.max(1, Math.floor(total / COUNTER_SHARDS));
export const SHARD_LIMITS = {
  eventsPerHour: perShard(EVENTS_PER_HOUR),
  newSessionsPerMinute: perShard(NEW_SESSIONS_PER_MINUTE),
  newReferrersPerHour: perShard(NEW_REFERRERS_PER_HOUR),
  referrerHostsPerDay: perShard(REFERRER_HOSTS_PER_DAY),
} as const;
/** Raw events older than this are deleted (rollups stay). */
export const RAW_EVENT_RETENTION_DAYS = 90;

// ---- Normalisation ---------------------------------------------------------

/**
 * The path as counted: query and fragment removed, lower-case, single
 * slashes, no trailing slash. Null when it is not a public page.
 */
export function normalisePath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_PATH_LENGTH * 2) return null;
  let path = raw.split(/[?#]/)[0].trim().toLowerCase();
  if (!path.startsWith("/")) return null;
  path = path.replace(/\/{2,}/g, "/");
  if (path.length > 1) path = path.replace(/\/+$/, "");
  if (path.length > MAX_PATH_LENGTH || !/^[a-z0-9/_\-.~]+$/.test(path)) return null;
  if (path.split("/").some((seg) => seg === "." || seg === "..")) return null;
  if (BLOCKED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))) return null;
  if (PUBLIC_SITE_PATHS.includes(path)) return path;
  if (PUBLIC_SITE_PREFIXES.some((p) => path.startsWith(p) && path.length > p.length)) return path;
  return null;
}

/** A host name: lower-case, no "www.", no port. Null when it isn't one. */
export function normaliseHost(raw: string): string | null {
  let host = raw.trim().toLowerCase().replace(/\.$/, "");
  if (host.startsWith("www.")) host = host.slice(4);
  if (!host || host.length > MAX_HOST_LENGTH || !/^[a-z0-9.-]+$/.test(host) || !host.includes(".")) return null;
  return host;
}

/**
 * The referrer's host, or null for none, invalid, non-web, or the site
 * itself (`siteHost`). Accepts a full URL or a bare host.
 */
export function normaliseReferrer(raw: unknown, siteHost?: string | null): string | null {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = normaliseHost(url.hostname);
  if (!host) return null;
  const self = siteHost ? normaliseHost(siteHost) : null;
  return self && host === self ? null : host;
}

/** The host of a site URL such as SITE_URL, or null. */
export function siteHostFrom(siteUrl: string | undefined): string | null {
  if (!siteUrl) return null;
  try {
    return normaliseHost(new URL(siteUrl).hostname);
  } catch {
    return null;
  }
}

export function isSessionId(raw: unknown): raw is string {
  return typeof raw === "string" && SESSION_ID.test(raw);
}

export type TrackInput = {
  type: "pageview" | "cta";
  path: unknown;
  sessionId: unknown;
  referrer?: unknown;
  device?: unknown;
  cta?: unknown;
};

export type TrackEvent = {
  type: "pageview" | "cta";
  path: string;
  sessionId: string;
  referrerHost: string | null;
  device: Device | null;
  cta: CtaId | null;
};

/** A validated event, or null when it should be dropped. */
export function normaliseEvent(input: TrackInput, siteHost?: string | null): TrackEvent | null {
  const path = normalisePath(input.path);
  if (!path || !isSessionId(input.sessionId)) return null;
  const cta = (CTA_IDS as readonly unknown[]).includes(input.cta) ? (input.cta as CtaId) : null;
  if (input.type === "cta" && !cta) return null;
  return {
    type: input.type,
    path,
    sessionId: input.sessionId,
    referrerHost: normaliseReferrer(input.referrer, siteHost),
    device: (DEVICES as readonly unknown[]).includes(input.device) ? (input.device as Device) : null,
    cta: input.type === "cta" ? cta : null,
  };
}

// ---- Browser helpers (used by the tracker on the public site) ---------------

const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|curl|wget|python|httpclient|java\/|go-http/i;

export function isBotUserAgent(ua: string | null | undefined): boolean {
  return !ua || BOT_UA.test(ua);
}

export function deviceClass(ua: string | null | undefined): Device {
  if (!ua) return "desktop";
  if (/ipad|tablet|kindle|silk|playbook|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return "mobile";
  return "desktop";
}

// ---- Rate limit --------------------------------------------------------------

export type SessionCounter = { events: number; minuteStart: number; minuteCount: number };

/**
 * Whether one more event from this session is allowed, and the counter after
 * it. `counter` is null for the session's first event of the day.
 */
export function takeSessionSlot(
  counter: SessionCounter | null,
  now: number,
): { ok: true; next: SessionCounter } | { ok: false } {
  if (!counter) return { ok: true, next: { events: 1, minuteStart: now, minuteCount: 1 } };
  if (counter.events >= SESSION_EVENTS_PER_DAY) return { ok: false };
  const sameMinute = now - counter.minuteStart < 60_000;
  if (sameMinute && counter.minuteCount >= SESSION_EVENTS_PER_MINUTE) return { ok: false };
  return {
    ok: true,
    next: {
      events: counter.events + 1,
      minuteStart: sameMinute ? counter.minuteStart : now,
      minuteCount: sameMinute ? counter.minuteCount + 1 : 1,
    },
  };
}

/** The counter shard for a session id (FNV-1a, stable across calls). */
export function shardOf(sessionId: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < sessionId.length; i++) {
    h ^= sessionId.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % COUNTER_SHARDS;
}

/** Hours since the epoch (UTC), the key of the hourly counters. */
export function utcHour(ms: number): number {
  return Math.floor(ms / 3_600_000);
}

/** One shard's counters for one hour. */
export type HourCounter = { events: number; minuteStart: number; minuteNewSessions: number; newReferrers: number };

/**
 * Whether the shard takes one more event this hour (and, for a session's
 * first event, one more new session this minute), and its counter after.
 * `counter` is null for the shard's first event of the hour.
 */
export function takeHourSlot(
  counter: HourCounter | null,
  now: number,
  newSession: boolean,
): { ok: true; next: HourCounter } | { ok: false } {
  const cur = counter ?? { events: 0, minuteStart: now, minuteNewSessions: 0, newReferrers: 0 };
  if (cur.events >= SHARD_LIMITS.eventsPerHour) return { ok: false };
  const sameMinute = now - cur.minuteStart < 60_000;
  const minuteNewSessions = sameMinute ? cur.minuteNewSessions : 0;
  if (newSession && minuteNewSessions >= SHARD_LIMITS.newSessionsPerMinute) return { ok: false };
  return {
    ok: true,
    next: {
      events: cur.events + 1,
      minuteStart: sameMinute ? cur.minuteStart : now,
      minuteNewSessions: minuteNewSessions + (newSession ? 1 : 0),
      newReferrers: cur.newReferrers,
    },
  };
}

/**
 * May this event add a referrer host row the site has not seen today? Only a
 * session's first page view counts toward referrers at all, and new hosts are
 * capped per hour and per day (per shard); past that they count as "other".
 */
export function mayAddReferrerHost(hour: Pick<HourCounter, "newReferrers">, hostsToday: number): boolean {
  return hour.newReferrers < SHARD_LIMITS.newReferrersPerHour && hostsToday < SHARD_LIMITS.referrerHostsPerDay;
}

// ---- Report ----------------------------------------------------------------

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];

export type DailyRow = {
  day: number;
  views: number;
  sessions: number;
  ctaClicks: number;
  mobile?: number;
  tablet?: number;
  desktop?: number;
  ctas?: Record<string, number>;
};
export type PageRow = { day: number; path: string; views: number };
export type ReferrerRow = { day: number; host: string; sessions: number };

type Totals = { views: number; sessions: number; viewsPerSession: number; ctaClicks: number };

/** Percent change from `prev` to `cur`, one decimal; null when there was nothing before. */
export function changePct(cur: number, prev: number): number | null {
  if (prev === 0) return null;
  return Math.round(((cur - prev) / prev) * 1000) / 10;
}

function totalsOf(rows: DailyRow[]): Totals {
  const views = rows.reduce((n, r) => n + r.views, 0);
  const sessions = rows.reduce((n, r) => n + r.sessions, 0);
  const ctaClicks = rows.reduce((n, r) => n + r.ctaClicks, 0);
  return { views, sessions, ctaClicks, viewsPerSession: sessions ? Math.round((views / sessions) * 100) / 100 : 0 };
}

function topBy<T extends string>(
  current: Map<T, number>,
  previous: Map<T, number>,
  limit: number,
): { key: T; value: number; previous: number; change: number | null }[] {
  return [...current.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([key, value]) => {
      const prev = previous.get(key) ?? 0;
      return { key, value, previous: prev, change: changePct(value, prev) };
    });
}

function sumBy<R extends { day: number }>(rows: R[], from: number, to: number, key: (r: R) => string, value: (r: R) => number) {
  const out = new Map<string, number>();
  for (const r of rows) {
    if (r.day < from || r.day > to) continue;
    out.set(key(r), (out.get(key(r)) ?? 0) + value(r));
  }
  return out;
}

/** One row per day: the counter shards of a day (and any older unsharded row) added up. */
export function mergeDaily(rows: DailyRow[]): Map<number, DailyRow> {
  const out = new Map<number, DailyRow>();
  for (const r of rows) {
    const cur = out.get(r.day);
    if (!cur) {
      out.set(r.day, { ...r, ctas: { ...(r.ctas ?? {}) } });
      continue;
    }
    cur.views += r.views;
    cur.sessions += r.sessions;
    cur.ctaClicks += r.ctaClicks;
    cur.mobile = (cur.mobile ?? 0) + (r.mobile ?? 0);
    cur.tablet = (cur.tablet ?? 0) + (r.tablet ?? 0);
    cur.desktop = (cur.desktop ?? 0) + (r.desktop ?? 0);
    const ctas = cur.ctas ?? {};
    for (const [id, n] of Object.entries(r.ctas ?? {})) ctas[id] = (ctas[id] ?? 0) + n;
    cur.ctas = ctas;
  }
  return out;
}

/**
 * The analytics report for the `days`-long period ending on `days[last]`,
 * compared with the period of the same length just before it. `periodDays`
 * and `previousDays` are the YYYYMMDD days of each period (oldest first);
 * rows may cover both.
 */
export function buildReport(
  periodDays: number[],
  previousDays: number[],
  rows: { daily: DailyRow[]; pages: PageRow[]; referrers: ReferrerRow[] },
  dayToIso: (day: number) => string,
  limit = 10,
) {
  const from = periodDays[0];
  const to = periodDays[periodDays.length - 1];
  const pFrom = previousDays[0];
  const pTo = previousDays[previousDays.length - 1];
  const byDay = mergeDaily(rows.daily);
  const cur = periodDays.map((d) => byDay.get(d)).filter((r): r is DailyRow => !!r);
  const prev = previousDays.map((d) => byDay.get(d)).filter((r): r is DailyRow => !!r);
  const totals = totalsOf(cur);
  const previous = totalsOf(prev);

  const pages = topBy(
    sumBy(rows.pages, from, to, (r) => r.path, (r) => r.views),
    sumBy(rows.pages, pFrom, pTo, (r) => r.path, (r) => r.views),
    limit,
  );
  const refCur = sumBy(rows.referrers, from, to, (r) => r.host, (r) => r.sessions);
  const refPrev = sumBy(rows.referrers, pFrom, pTo, (r) => r.host, (r) => r.sessions);
  const referred = (m: Map<string, number>) => [...m.values()].reduce((n, v) => n + v, 0);
  const ctas = new Map<string, number>();
  const devices = { mobile: 0, tablet: 0, desktop: 0 };
  for (const r of cur) {
    for (const [id, n] of Object.entries(r.ctas ?? {})) ctas.set(id, (ctas.get(id) ?? 0) + n);
    devices.mobile += r.mobile ?? 0;
    devices.tablet += r.tablet ?? 0;
    devices.desktop += r.desktop ?? 0;
  }

  return {
    days: periodDays.length,
    from: dayToIso(from),
    to: dayToIso(to),
    totals,
    previous,
    change: {
      views: changePct(totals.views, previous.views),
      sessions: changePct(totals.sessions, previous.sessions),
      viewsPerSession: changePct(totals.viewsPerSession, previous.viewsPerSession),
      ctaClicks: changePct(totals.ctaClicks, previous.ctaClicks),
    },
    series: periodDays.map((d) => {
      const r = byDay.get(d);
      return { date: dayToIso(d), views: r?.views ?? 0, sessions: r?.sessions ?? 0, ctaClicks: r?.ctaClicks ?? 0 };
    }),
    topPages: pages.map((p) => ({ path: p.key, views: p.value, previousViews: p.previous, change: p.change })),
    topReferrers: topBy(refCur, refPrev, limit).map((r) => ({
      host: r.key,
      sessions: r.value,
      previousSessions: r.previous,
      change: r.change,
    })),
    /** Sessions that arrived without an outside referrer. */
    direct: {
      sessions: Math.max(0, totals.sessions - referred(refCur)),
      previousSessions: Math.max(0, previous.sessions - referred(refPrev)),
    },
    devices,
    ctas: [...ctas.entries()].sort((a, b) => b[1] - a[1]).map(([id, clicks]) => ({ id, clicks })),
  };
}
