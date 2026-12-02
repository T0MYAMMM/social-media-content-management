import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireRole } from "./lib/auth";
import { writeAudit } from "./lib/auditWrite";
import { AUDIT_ACTION_NAMES, AUDIT_SCAN_CAP, pageTotals, pageWindow, type AuditAction } from "./lib/audit";
import { fieldKey, isAuditSummaryKey, legacySummary, type AuditSummary } from "./lib/auditSummary";
import { ROLE } from "./schema";

// Audit log. Entries are written by the mutations that make the change
// (lib/auditWrite.ts) or, from actions, through `record`. Reading is admin+.

const SEVERITY = v.union(v.literal("info"), v.literal("warn"), v.literal("alert"));

/**
 * One page of the audit log, newest first, with numbered-page totals.
 *
 * Convex has no OFFSET, so a page is read as: walk the best index for the
 * filters (actor > action > severity > time) newest first, apply the other
 * filters, take at most AUDIT_SCAN_CAP + 1 matches, slice the page out and
 * report the count. Any page number can be opened directly and the total is
 * exact up to the cap; past it `capped: true` and only the newest
 * AUDIT_SCAN_CAP entries are reachable (narrow the filters to see older ones).
 */
export const list = query({
  args: {
    page: v.optional(v.number()), // 1-based
    pageSize: v.optional(v.number()), // default 25, max 100
    action: v.optional(v.string()),
    actorId: v.optional(v.id("users")),
    severity: v.optional(SEVERITY),
  },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const { page, pageSize, start, end } = pageWindow(args.page, args.pageSize);
    const { action, actorId, severity } = args;

    const base = actorId
      ? ctx.db.query("auditLog").withIndex("by_actor_ts", (q) => q.eq("actorId", actorId))
      : action
        ? ctx.db.query("auditLog").withIndex("by_action_ts", (q) => q.eq("action", action))
        : severity
          ? ctx.db.query("auditLog").withIndex("by_severity_ts", (q) => q.eq("severity", severity))
          : ctx.db.query("auditLog").withIndex("by_ts");
    const matches = await base
      .order("desc")
      .filter((q) =>
        q.and(
          action && actorId ? q.eq(q.field("action"), action) : true,
          severity && (actorId || action) ? q.eq(q.field("severity"), severity) : true,
        ),
      )
      .take(AUDIT_SCAN_CAP + 1);

    const { total, capped, totalPages } = pageTotals(matches.length, pageSize);
    return {
      items: matches.slice(start, Math.min(end, total)).map(toRow),
      page,
      pageSize,
      total,
      totalPages,
      capped,
    };
  },
});

/** The action names that can appear in the log (for the filter menu). */
export const actions = query({
  args: {},
  handler: async (ctx): Promise<AuditAction[]> => {
    await requireRole(ctx, "admin");
    return AUDIT_ACTION_NAMES;
  },
});

/**
 * The entry's summary as key + params for the dictionary. Older entries only
 * stored English text; it is mapped back to a key here.
 */
function structuredSummary(e: Doc<"auditLog">): AuditSummary | null {
  if (isAuditSummaryKey(e.summaryKey)) return { key: e.summaryKey, params: e.summaryParams ?? {} };
  return legacySummary(e.summary);
}

function toRow(e: Doc<"auditLog">) {
  const summary = structuredSummary(e);
  return {
    _id: e._id,
    ts: e.ts,
    actor: { id: e.actorId ?? null, label: e.actorLabel, role: e.actorRole ?? null },
    action: e.action,
    severity: e.severity,
    target: { type: e.targetType, id: e.targetId ?? null, label: e.targetLabel ?? null },
    summary: e.summary ?? null, // English text, kept for older UIs
    summaryKey: summary?.key ?? null,
    summaryParams: summary?.params ?? null,
    changes: (e.changes ?? []).map((c) => ({ ...c, field: fieldKey(c.field) })),
  };
}

/**
 * Write an entry from an action (actions have no db). Internal only; the
 * calling action has already checked the actor's role.
 */
export const record = internalMutation({
  args: {
    actorId: v.optional(v.id("users")),
    actorRole: v.optional(ROLE),
    action: v.string(),
    severity: v.optional(SEVERITY),
    targetType: v.string(),
    targetId: v.optional(v.string()),
    targetLabel: v.optional(v.string()),
    summaryKey: v.optional(v.string()),
    summaryParams: v.optional(v.record(v.string(), v.union(v.string(), v.number()))),
  },
  handler: async (ctx, { actorId, actorRole, action, summaryKey, summaryParams, ...entry }) => {
    if (!AUDIT_ACTION_NAMES.includes(action as AuditAction)) throw new Error(`Unknown audit action: ${action}`);
    if (summaryKey !== undefined && !isAuditSummaryKey(summaryKey)) throw new Error(`Unknown audit summary: ${summaryKey}`);
    const summary = summaryKey ? { key: summaryKey, params: summaryParams ?? {} } : undefined;
    const actor = actorId && actorRole ? { userId: actorId, role: actorRole } : null;
    let { targetLabel } = entry;
    if (!targetLabel && entry.targetType === "content" && entry.targetId) {
      const itemId = ctx.db.normalizeId("contentItems", entry.targetId);
      targetLabel = itemId ? (await ctx.db.get(itemId))?.title : undefined;
    }
    await writeAudit(ctx, actor, { action: action as AuditAction, ...entry, targetLabel, summary });
  },
});
