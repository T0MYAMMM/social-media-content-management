import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { AUDIT_ACTIONS, MAX_CHANGES, cleanText, type AuditAction, type AuditChange, type AuditSeverity } from "./audit";
import { englishSummary, type AuditSummary } from "./auditSummary";
import type { Role } from "./roles";

/** Who did it: a member (from requireRole) or null for system / CLI actions. */
export type AuditActor = { userId: Id<"users">; role: Role; user?: Doc<"users"> } | null;

export type AuditEntry = {
  action: AuditAction;
  targetType: string;
  targetId?: string;
  targetLabel?: string;
  /** Structured summary: stored as key + params, plus English text for older readers. */
  summary?: AuditSummary;
  changes?: AuditChange[];
  /** Overrides the action's default severity. */
  severity?: AuditSeverity;
};

/**
 * Append one audit entry inside the caller's mutation, so it commits (or rolls
 * back) with the change it describes. Callers pass changes through
 * summarizeChanges, which redacts secret fields.
 */
export async function writeAudit(ctx: MutationCtx, actor: AuditActor, entry: AuditEntry): Promise<void> {
  const user = actor ? (actor.user ?? (await ctx.db.get(actor.userId))) : null;
  const changes = entry.changes?.slice(0, MAX_CHANGES);
  await ctx.db.insert("auditLog", {
    ts: Date.now(),
    actorId: actor?.userId,
    actorLabel: actor ? user?.name || user?.email || "Removed member" : "System",
    actorRole: actor?.role,
    action: entry.action,
    severity: entry.severity ?? AUDIT_ACTIONS[entry.action],
    targetType: entry.targetType,
    targetId: entry.targetId,
    targetLabel: cleanText(entry.targetLabel),
    summary: entry.summary ? cleanText(englishSummary(entry.summary)) : undefined,
    summaryKey: entry.summary?.key,
    summaryParams: entry.summary ? cleanParams(entry.summary.params) : undefined,
    changes: changes && changes.length > 0 ? changes : undefined,
  });
}

/** Longest param value kept: long enough for any server message to stay translatable. */
const MAX_PARAM_LENGTH = 300;

/** Params as single-line values, capped. */
function cleanParams(params: AuditSummary["params"]): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(params)) {
    out[k] = typeof v === "number" ? v : v.replace(/\s+/g, " ").trim().slice(0, MAX_PARAM_LENGTH);
  }
  return out;
}
