import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { requireRole } from "./lib/auth";
import { addDays, dayList, dayToIso, utcDay } from "./lib/days";
import {
  OTHER_REFERRER,
  RAW_EVENT_RETENTION_DAYS,
  buildReport,
  mayAddReferrerHost,
  normaliseEvent,
  shardOf,
  siteHostFrom,
  takeHourSlot,
  takeSessionSlot,
  utcHour,
  type TrackEvent,
} from "./lib/siteAnalytics";

// Public site analytics. `track` is public by design (the marketing site
// calls it signed out); it records nothing that identifies a person and
// silently drops anything invalid, over a limit or from a non-public page.
// `overview` is admin+.

/** Record one page view or CTA click. Always returns null, recorded or not. */
export const track = mutation({
  args: {
    type: v.union(v.literal("pageview"), v.literal("cta")),
    path: v.string(),
    sessionId: v.string(),
    referrer: v.optional(v.string()),
    device: v.optional(v.string()),
    cta: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const event = normaliseEvent(args, siteHostFrom(process.env.SITE_URL));
    if (!event) return null;
    const now = Date.now();
    const day = utcDay(now);
    const hour = utcHour(now);
    const shard = shardOf(event.sessionId);

    const session = await ctx.db
      .query("siteSessions")
      .withIndex("by_day_session", (q) => q.eq("day", day).eq("sessionId", event.sessionId))
      .unique();
    const slot = takeSessionSlot(session, now);
    if (!slot.ok) return null;
    const newSession = !session;

    const hourRow = await ctx.db
      .query("siteHourly")
      .withIndex("by_hour_shard", (q) => q.eq("hour", hour).eq("shard", shard))
      .unique();
    const hourSlot = takeHourSlot(hourRow, now, newSession);
    if (!hourSlot.ok) return null;

    if (session) await ctx.db.patch(session._id, slot.next);
    else await ctx.db.insert("siteSessions", { day, sessionId: event.sessionId, ...slot.next });

    const daily = await ctx.db
      .query("siteDaily")
      .withIndex("by_day_shard", (q) => q.eq("day", day).eq("shard", shard))
      .unique();
    // Referrers count once per session, on its first page view.
    const referrer =
      newSession && event.type === "pageview" && event.referrerHost
        ? await countReferrer(ctx, day, event.referrerHost, mayAddReferrerHost(hourSlot.next, daily?.referrerHosts ?? 0))
        : null;
    const hourNext = { ...hourSlot.next, newReferrers: hourSlot.next.newReferrers + (referrer === "new" ? 1 : 0) };
    if (hourRow) await ctx.db.patch(hourRow._id, hourNext);
    else await ctx.db.insert("siteHourly", { hour, shard, ...hourNext });

    await bumpDaily(ctx, day, shard, daily, event, newSession, referrer);
    if (event.type === "pageview") await bumpPage(ctx, day, shard, event.path);

    await ctx.db.insert("siteEvents", {
      ts: now,
      day,
      sessionId: event.sessionId,
      type: event.type,
      path: event.path,
      ...(event.referrerHost ? { referrerHost: event.referrerHost } : {}),
      ...(event.device ? { device: event.device } : {}),
      ...(event.cta ? { cta: event.cta } : {}),
    });
    return null;
  },
});

/**
 * Add a session to the referrer's daily row. A host not seen today gets its
 * own row only while `mayAddHost` (the hourly and daily new-host limits);
 * otherwise it is counted under "other". Returns "new" when a host row was
 * added so the counters can follow.
 */
async function countReferrer(ctx: MutationCtx, day: number, host: string, mayAddHost: boolean): Promise<"new" | "existing"> {
  const find = (h: string) =>
    ctx.db
      .query("siteDailyReferrers")
      .withIndex("by_day_host", (q) => q.eq("day", day).eq("host", h))
      .unique();
  const row = await find(host);
  if (row) {
    await ctx.db.patch(row._id, { sessions: row.sessions + 1 });
    return "existing";
  }
  if (mayAddHost) {
    await ctx.db.insert("siteDailyReferrers", { day, host, sessions: 1 });
    return "new";
  }
  const other = await find(OTHER_REFERRER);
  if (other) await ctx.db.patch(other._id, { sessions: other.sessions + 1 });
  else await ctx.db.insert("siteDailyReferrers", { day, host: OTHER_REFERRER, sessions: 1 });
  return "existing";
}

async function bumpDaily(
  ctx: MutationCtx,
  day: number,
  shard: number,
  daily: Doc<"siteDaily"> | null,
  event: TrackEvent,
  newSession: boolean,
  referrer: "new" | "existing" | null,
): Promise<void> {
  const cur: Omit<Doc<"siteDaily">, "_id" | "_creationTime" | "day" | "shard"> = daily ?? { events: 0, views: 0, sessions: 0, ctaClicks: 0, mobile: 0, tablet: 0, desktop: 0, ctas: {}, referrerHosts: 0 };
  const next = {
    events: cur.events + 1,
    views: cur.views + (event.type === "pageview" ? 1 : 0),
    sessions: cur.sessions + (newSession ? 1 : 0),
    ctaClicks: cur.ctaClicks + (event.type === "cta" ? 1 : 0),
    mobile: cur.mobile + (newSession && event.device === "mobile" ? 1 : 0),
    tablet: cur.tablet + (newSession && event.device === "tablet" ? 1 : 0),
    desktop: cur.desktop + (newSession && event.device === "desktop" ? 1 : 0),
    ctas: event.cta ? { ...cur.ctas, [event.cta]: (cur.ctas[event.cta] ?? 0) + 1 } : cur.ctas,
    referrerHosts: cur.referrerHosts + (referrer === "new" ? 1 : 0),
  };
  if (daily) await ctx.db.patch(daily._id, next);
  else await ctx.db.insert("siteDaily", { day, shard, ...next });
}

async function bumpPage(ctx: MutationCtx, day: number, shard: number, path: string): Promise<void> {
  const row = await ctx.db
    .query("siteDailyPages")
    .withIndex("by_day_path_shard", (q) => q.eq("day", day).eq("path", path).eq("shard", shard))
    .unique();
  if (row) await ctx.db.patch(row._id, { views: row.views + 1 });
  else await ctx.db.insert("siteDailyPages", { day, path, shard, views: 1 });
}

const PAGE_ROWS_READ = 4000;
const REFERRER_ROWS_READ = 12000;

/** Site traffic for the last 7, 30 or 90 UTC days vs the period before (admin+). */
export const overview = query({
  args: { days: v.union(v.literal(7), v.literal(30), v.literal(90)) },
  handler: async (ctx, { days }) => {
    await requireRole(ctx, "admin");
    const today = utcDay(Date.now());
    const periodDays = dayList(today, days);
    const previousDays = dayList(addDays(today, -days), days);
    const from = previousDays[0];
    const daily = await ctx.db
      .query("siteDaily")
      .withIndex("by_day", (q) => q.gte("day", from).lte("day", today))
      .collect();
    const pages = await ctx.db
      .query("siteDailyPages")
      .withIndex("by_day_path", (q) => q.gte("day", from).lte("day", today))
      .order("desc")
      .take(PAGE_ROWS_READ);
    const referrers = await ctx.db
      .query("siteDailyReferrers")
      .withIndex("by_day_host", (q) => q.gte("day", from).lte("day", today))
      .order("desc")
      .take(REFERRER_ROWS_READ);
    const report = buildReport(periodDays, previousDays, { daily, pages, referrers }, dayToIso);
    return {
      ...report,
      /** True when the page or referrer lists hit the read cap (oldest days left out). */
      truncated: pages.length === PAGE_ROWS_READ || referrers.length === REFERRER_ROWS_READ,
    };
  },
});

const PRUNE_BATCH = 500;

/** Delete raw events past retention and session and hourly counters older than two days (cron). */
export const prune = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const cutoff = now - RAW_EVENT_RETENTION_DAYS * 86_400_000;
    const old = await ctx.db
      .query("siteEvents")
      .withIndex("by_ts", (q) => q.lt("ts", cutoff))
      .take(PRUNE_BATCH);
    for (const e of old) await ctx.db.delete(e._id);

    const sessionCutoff = addDays(utcDay(now), -2);
    const sessions = await ctx.db
      .query("siteSessions")
      .withIndex("by_day_session", (q) => q.lt("day", sessionCutoff))
      .take(PRUNE_BATCH);
    for (const s of sessions) await ctx.db.delete(s._id);

    const hours = await ctx.db
      .query("siteHourly")
      .withIndex("by_hour_shard", (q) => q.lt("hour", utcHour(now) - 48))
      .take(PRUNE_BATCH);
    for (const h of hours) await ctx.db.delete(h._id);

    if (old.length === PRUNE_BATCH || sessions.length === PRUNE_BATCH || hours.length === PRUNE_BATCH) {
      await ctx.scheduler.runAfter(0, internal.siteAnalytics.prune, {});
    }
    return { events: old.length, sessions: sessions.length, hours: hours.length };
  },
});
