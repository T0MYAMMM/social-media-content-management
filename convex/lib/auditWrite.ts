import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { AUDIT_ACTIONS, MAX_CHANGES, cleanText, type AuditAction, type AuditChange, type AuditSeverity } from "./audit";
import type { Role } from "./roles";

/** Who did it: a member (from requireRole) or null for system / CLI actions. */
export type AuditActor = { userId: Id<"users">; role: Role; user?: Doc<"users"> } | null;

export type AuditEntry = {
  action: AuditAction;
  targetType: string;
  targetId?: string;
  targetLabel?: string;
  summary?: string;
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
    summary: cleanText(entry.summary),
    changes: changes && changes.length > 0 ? changes : undefined,
  });
}
