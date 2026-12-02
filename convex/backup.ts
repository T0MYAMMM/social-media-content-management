import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireRole } from "./lib/auth";
import { writeAudit } from "./lib/auditWrite";
import { stripSecrets } from "./lib/accountTokens";

// One-click backup / restore for the owner. Exports a structured JSON snapshot
// of content (NOT auth tables — never export credentials), which the owner
// downloads from the admin panel; restore wipes content and re-inserts from a
// snapshot. Data lives in Convex, so this is the owner's portable copy.

// Content tables only. Auth tables (users, authAccounts, authSessions, …) are
// deliberately excluded — secrets never leave the backend.
const CONTENT_TABLES = [
  "socialAccounts",
  "contentIdeas",
  "contentItems",
  "mediaAssets",
  "interactions",
  "brandProfile",
] as const;

const SNAPSHOT_VERSION = 2;

export const exportAll = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    const tables: Record<string, unknown[]> = {};
    for (const t of CONTENT_TABLES) {
      const rows = await ctx.db.query(t).collect();
      // OAuth tokens never leave the backend, not even in the owner's backup
      // (a restored account must be reconnected).
      tables[t] = t === "socialAccounts" ? rows.map(stripSecrets) : rows;
    }
    return { snapshotVersion: SNAPSHOT_VERSION, exportedAt: Date.now(), tables };
  },
});

// Strip Convex system fields so a doc can be re-inserted cleanly.
function clean<T extends Record<string, unknown>>(doc: T): Omit<T, "_id" | "_creationTime"> {
  const { _id, _creationTime, ...rest } = doc as Record<string, unknown>;
  void _id;
  void _creationTime;
  return rest as Omit<T, "_id" | "_creationTime">;
}

export const importAll = mutation({
  args: { snapshot: v.any() },
  handler: async (ctx, { snapshot }) => {
    const me = await requireRole(ctx, "owner");
    const tables = (snapshot?.tables ?? {}) as Record<string, Array<Record<string, unknown>>>;

    // 1. Wipe existing content (replace semantics — the owner is restoring).
    for (const t of CONTENT_TABLES) {
      const existing = await ctx.db.query(t).collect();
      for (const row of existing) await ctx.db.delete(row._id);
    }

    // 2. Re-insert. These tables have no cross-table FKs that need remapping
    //    (contentItems references media/ideas by plain string ids, which we
    //    keep as-is since the source export preserves them on a full restore).
    let inserted = 0;
    for (const t of CONTENT_TABLES) {
      for (const doc of tables[t] ?? []) {
        // Never accept credentials from an uploaded snapshot either.
        await ctx.db.insert(t, clean(t === "socialAccounts" ? stripSecrets(doc) : doc) as never);
        inserted++;
      }
    }

    await writeAudit(ctx, me, {
      action: "backup.restore",
      targetType: "backup",
      targetLabel: "Content backup",
      summary: `Replaced content with a snapshot (${inserted} rows)`,
    });
    return { ok: true as const, inserted };
  },
});
