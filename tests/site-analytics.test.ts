import { describe, expect, it } from "vitest";
import {
  COUNTER_SHARDS,
  EVENTS_PER_HOUR,
  NEW_SESSIONS_PER_MINUTE,
  REFERRER_HOSTS_PER_DAY,
  SHARD_LIMITS,
  SESSION_EVENTS_PER_DAY,
  SESSION_EVENTS_PER_MINUTE,
  buildReport,
  changePct,
  deviceClass,
  isBotUserAgent,
  mayAddReferrerHost,
  mergeDaily,
  normaliseEvent,
  normalisePath,
  normaliseReferrer,
  shardOf,
  siteHostFrom,
  takeHourSlot,
  takeSessionSlot,
  utcHour,
  type HourCounter,
  type SessionCounter,
} from "../convex/lib/siteAnalytics";
import { dayList, dayToIso } from "../convex/lib/days";

const SESSION = "k3J9-abc_DEF12345";

describe("normalisePath", () => {
  it("strips query strings, fragments and trailing slashes", () => {
    expect(normalisePath("/")).toBe("/");
    expect(normalisePath("/?utm_source=x&ref=y")).toBe("/");
    expect(normalisePath("/#pricing")).toBe("/");
    expect(normalisePath("//")).toBe("/");
  });

  it("rejects admin, auth, api and unknown paths", () => {
    for (const p of ["/dashboard", "/dashboard/ai-config", "/admin", "/login", "/setup", "/api/x", "/_next/static/a.js", "/pricing-not-a-page"]) {
      expect(normalisePath(p)).toBeNull();
    }
  });

  it("rejects non-paths and oversize input", () => {
    for (const p of [undefined, 42, "", "dashboard", "https://evil.example/", "/../dashboard", `/${"a".repeat(500)}`, "/<script>"]) {
      expect(normalisePath(p)).toBeNull();
    }
  });
});

describe("normaliseReferrer", () => {
  it("keeps only a cleaned host", () => {
    expect(normaliseReferrer("https://www.Google.com/search?q=cadence")).toBe("google.com");
    expect(normaliseReferrer("https://t.co:443/abc")).toBe("t.co");
    expect(normaliseReferrer("news.ycombinator.com")).toBe("news.ycombinator.com");
  });

  it("drops self-referrals, non-web schemes and junk", () => {
    const self = siteHostFrom("https://www.cadence.example");
    expect(self).toBe("cadence.example");
    expect(normaliseReferrer("https://cadence.example/", self)).toBeNull();
    expect(normaliseReferrer("https://www.cadence.example/x", self)).toBeNull();
    for (const r of [undefined, "", "android-app://com.x", "javascript:alert(1)", "localhost", "https://intranet/"]) {
      expect(normaliseReferrer(r, self)).toBeNull();
    }
  });
});

describe("normaliseEvent", () => {
  it("accepts a page view and coerces unknown optional fields to null", () => {
    expect(normaliseEvent({ type: "pageview", path: "/?a=1", sessionId: SESSION, referrer: "https://x.com/", device: "fridge" })).toEqual({
      type: "pageview",
      path: "/",
      sessionId: SESSION,
      referrerHost: "x.com",
      device: null,
      cta: null,
    });
  });

  it("needs a valid session id, and a known id for CTA clicks", () => {
    expect(normaliseEvent({ type: "pageview", path: "/", sessionId: "short" })).toBeNull();
    expect(normaliseEvent({ type: "pageview", path: "/", sessionId: "has space in it" })).toBeNull();
    expect(normaliseEvent({ type: "cta", path: "/", sessionId: SESSION, cta: "nope" })).toBeNull();
    expect(normaliseEvent({ type: "cta", path: "/", sessionId: SESSION, cta: "pricing", device: "mobile" })).toMatchObject({
      type: "cta",
      cta: "pricing",
      device: "mobile",
    });
    expect(normaliseEvent({ type: "pageview", path: "/", sessionId: SESSION, cta: "hero" })?.cta).toBeNull();
  });
});

describe("browser helpers", () => {
  it("spots bots and missing user agents", () => {
    expect(isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 HeadlessChrome/120")).toBe(true);
    expect(isBotUserAgent("")).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36")).toBe(false);
  });

  it("classifies devices coarsely", () => {
    expect(deviceClass("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile/15E148")).toBe("mobile");
    expect(deviceClass("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari")).toBe("mobile");
    expect(deviceClass("Mozilla/5.0 (iPad; CPU OS 17_0)")).toBe("tablet");
    expect(deviceClass("Mozilla/5.0 (Linux; Android 14; SM-X710) Safari")).toBe("tablet");
    expect(deviceClass("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)")).toBe("desktop");
  });
});

describe("takeSessionSlot", () => {
  const t0 = 1_000_000;

  it("starts a counter on the first event", () => {
    expect(takeSessionSlot(null, t0)).toEqual({ ok: true, next: { events: 1, minuteStart: t0, minuteCount: 1 } });
  });

  it("limits events per minute and resets after a minute", () => {
    const full: SessionCounter = { events: SESSION_EVENTS_PER_MINUTE, minuteStart: t0, minuteCount: SESSION_EVENTS_PER_MINUTE };
    expect(takeSessionSlot(full, t0 + 59_000).ok).toBe(false);
    expect(takeSessionSlot(full, t0 + 60_000)).toEqual({
      ok: true,
      next: { events: SESSION_EVENTS_PER_MINUTE + 1, minuteStart: t0 + 60_000, minuteCount: 1 },
    });
  });

  it("limits events per day", () => {
    expect(takeSessionSlot({ events: SESSION_EVENTS_PER_DAY, minuteStart: 0, minuteCount: 0 }, t0).ok).toBe(false);
  });
});

describe("buildReport", () => {
  const today = 20261202;
  const period = dayList(today, 7);
  const previous = dayList(20261125, 7);
  const daily = [
    { day: 20261202, views: 30, sessions: 10, ctaClicks: 2, mobile: 6, tablet: 0, desktop: 4, ctas: { hero: 2 } },
    { day: 20261128, views: 10, sessions: 5, ctaClicks: 1, mobile: 1, tablet: 1, desktop: 3, ctas: { pricing: 1 } },
    { day: 20261120, views: 20, sessions: 10, ctaClicks: 0 }, // previous period
    { day: 20261101, views: 999, sessions: 999, ctaClicks: 9 }, // outside both
  ];
  const pages = [
    { day: 20261202, path: "/", views: 30 },
    { day: 20261128, path: "/", views: 10 },
    { day: 20261120, path: "/", views: 20 },
  ];
  const referrers = [
    { day: 20261202, host: "google.com", sessions: 4 },
    { day: 20261202, host: "x.com", sessions: 4 },
    { day: 20261128, host: "x.com", sessions: 1 },
    { day: 20261120, host: "google.com", sessions: 8 },
  ];
  const r = buildReport(period, previous, { daily, pages, referrers }, dayToIso);

  it("totals the period and compares it with the one before", () => {
    expect(r.from).toBe("2026-11-26");
    expect(r.to).toBe("2026-12-02");
    expect(r.totals).toEqual({ views: 40, sessions: 15, ctaClicks: 3, viewsPerSession: 2.67 });
    expect(r.previous).toEqual({ views: 20, sessions: 10, ctaClicks: 0, viewsPerSession: 2 });
    expect(r.change).toEqual({ views: 100, sessions: 50, viewsPerSession: 33.5, ctaClicks: null });
  });

  it("fills a zero for every day without traffic", () => {
    expect(r.series).toHaveLength(7);
    expect(r.series[0]).toEqual({ date: "2026-11-26", views: 0, sessions: 0, ctaClicks: 0 });
    expect(r.series[6]).toEqual({ date: "2026-12-02", views: 30, sessions: 10, ctaClicks: 2 });
  });

  it("ranks pages and referrers with their own change", () => {
    expect(r.topPages).toEqual([{ path: "/", views: 40, previousViews: 20, change: 100 }]);
    expect(r.topReferrers).toEqual([
      { host: "x.com", sessions: 5, previousSessions: 0, change: null },
      { host: "google.com", sessions: 4, previousSessions: 8, change: -50 },
    ]);
    expect(r.direct).toEqual({ sessions: 6, previousSessions: 2 });
  });

  it("sums devices and CTA clicks for the period", () => {
    expect(r.devices).toEqual({ mobile: 7, tablet: 1, desktop: 7 });
    expect(r.ctas).toEqual([
      { id: "hero", clicks: 2 },
      { id: "pricing", clicks: 1 },
    ]);
  });

  it("rounds percentage change to one decimal", () => {
    expect(changePct(3, 0)).toBeNull();
    expect(changePct(0, 4)).toBe(-100);
    expect(changePct(4, 3)).toBe(33.3);
  });
});

describe("counter shards", () => {
  it("map a session id to a stable shard in range, spread across all shards", () => {
    expect(shardOf(SESSION)).toBe(shardOf(SESSION));
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const shard = shardOf(`session-${i}-abcdef`);
      expect(shard).toBeGreaterThanOrEqual(0);
      expect(shard).toBeLessThan(COUNTER_SHARDS);
      seen.add(shard);
    }
    expect(seen.size).toBe(COUNTER_SHARDS);
  });

  it("split each site-wide limit so the shards add up to no more than it", () => {
    expect(SHARD_LIMITS.eventsPerHour * COUNTER_SHARDS).toBeLessThanOrEqual(EVENTS_PER_HOUR);
    expect(SHARD_LIMITS.newSessionsPerMinute * COUNTER_SHARDS).toBeLessThanOrEqual(NEW_SESSIONS_PER_MINUTE);
    expect(SHARD_LIMITS.referrerHostsPerDay * COUNTER_SHARDS).toBeLessThanOrEqual(REFERRER_HOSTS_PER_DAY);
  });

  it("count hours since the epoch", () => {
    expect(utcHour(0)).toBe(0);
    expect(utcHour(3_600_000 * 5 + 59_999)).toBe(5);
  });
});

describe("takeHourSlot", () => {
  const t0 = 1_800_000_000_000;
  const counter = (over: Partial<HourCounter> = {}): HourCounter => ({
    events: 0,
    minuteStart: t0,
    minuteNewSessions: 0,
    newReferrers: 0,
    ...over,
  });

  it("starts a shard's hour and counts new sessions", () => {
    expect(takeHourSlot(null, t0, true)).toEqual({
      ok: true,
      next: { events: 1, minuteStart: t0, minuteNewSessions: 1, newReferrers: 0 },
    });
    expect(takeHourSlot(null, t0, false)).toMatchObject({ ok: true, next: { minuteNewSessions: 0 } });
  });

  it("drops everything once the shard's hourly share is used up", () => {
    const full = counter({ events: SHARD_LIMITS.eventsPerHour });
    expect(takeHourSlot(full, t0 + 1000, false).ok).toBe(false);
    expect(takeHourSlot(full, t0 + 1000, true).ok).toBe(false);
  });

  it("throttles new sessions per minute but lets known sessions through", () => {
    const busy = counter({ events: 10, minuteNewSessions: SHARD_LIMITS.newSessionsPerMinute });
    expect(takeHourSlot(busy, t0 + 1000, true).ok).toBe(false);
    expect(takeHourSlot(busy, t0 + 1000, false)).toMatchObject({ ok: true, next: { events: 11 } });
    expect(takeHourSlot(busy, t0 + 60_000, true)).toMatchObject({
      ok: true,
      next: { minuteStart: t0 + 60_000, minuteNewSessions: 1 },
    });
  });

  it("keeps the referrer count for the caller to update", () => {
    expect(takeHourSlot(counter({ newReferrers: 2 }), t0, true)).toMatchObject({ ok: true, next: { newReferrers: 2 } });
  });
});

describe("mayAddReferrerHost", () => {
  it("allows a new host only under both the hourly and the daily share", () => {
    expect(mayAddReferrerHost({ newReferrers: 0 }, 0)).toBe(true);
    expect(mayAddReferrerHost({ newReferrers: SHARD_LIMITS.newReferrersPerHour }, 0)).toBe(false);
    expect(mayAddReferrerHost({ newReferrers: 0 }, SHARD_LIMITS.referrerHostsPerDay)).toBe(false);
  });
});

describe("mergeDaily", () => {
  it("adds up a day's shards and an older unsharded row", () => {
    const merged = mergeDaily([
      { day: 20261201, views: 3, sessions: 2, ctaClicks: 1, mobile: 1, desktop: 1, ctas: { hero: 1 } },
      { day: 20261201, views: 5, sessions: 1, ctaClicks: 2, mobile: 1, ctas: { hero: 1, final: 1 } },
      { day: 20261202, views: 1, sessions: 1, ctaClicks: 0 },
    ]);
    expect(merged.get(20261201)).toEqual({
      day: 20261201,
      views: 8,
      sessions: 3,
      ctaClicks: 3,
      mobile: 2,
      tablet: 0,
      desktop: 1,
      ctas: { hero: 2, final: 1 },
    });
    expect(merged.get(20261202)).toMatchObject({ views: 1, sessions: 1 });
  });

  it("does not change the rows it was given", () => {
    const row = { day: 1, views: 1, sessions: 1, ctaClicks: 0, ctas: { hero: 1 } };
    mergeDaily([row, { ...row }]);
    expect(row).toEqual({ day: 1, views: 1, sessions: 1, ctaClicks: 0, ctas: { hero: 1 } });
  });

  it("feeds buildReport, which counts sharded days once", () => {
    const period = dayList(20261202, 2);
    const previous = dayList(20261130, 2);
    const daily = [
      { day: 20261202, views: 2, sessions: 1, ctaClicks: 0 },
      { day: 20261202, views: 3, sessions: 2, ctaClicks: 1 },
    ];
    const r = buildReport(period, previous, { daily, pages: [], referrers: [] }, dayToIso);
    expect(r.totals).toMatchObject({ views: 5, sessions: 3, ctaClicks: 1 });
    expect(r.series.find((d) => d.date === dayToIso(20261202))).toMatchObject({ views: 5, sessions: 3 });
  });
});
