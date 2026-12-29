import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireRole } from "./lib/auth";
import { writeAudit } from "./lib/auditWrite";
import { stripSecrets } from "./lib/accountTokens";
import {
  BACKUP_TABLES,
  SNAPSHOT_VERSION,
  remapReferences,
  validateBackup,
  type BackupTable,
  type ValidatorLike,
} from "./lib/backupValidate";
import schema from "./schema";

// One-click backup / restore for the owner. Exports a structured JSON snapshot
// of content (NOT auth tables — never export credentials), which the owner
// downloads from the admin panel; restore checks the snapshot, then wipes
// content and re-inserts from it. Data lives in Convex, so this is the owner's
// portable copy.

// Content tables only. Auth tables (users, authAccounts, authSessions, …) are
// deliberately excluded — secrets never leave the backend.
const CONTENT_TABLES = BACKUP_TABLES;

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

/** Table validators from the schema, so restore checks cannot drift from it. */
const VALIDATORS = Object.fromEntries(
  BACKUP_TABLES.map((t) => [t, schema.tables[t].validator as unknown as ValidatorLike]),
) as Record<BackupTable, ValidatorLike>;

/**
 * Replace content with a snapshot (owner only). The whole snapshot is checked
 * first (shape, size, every row against the schema); nothing is deleted unless
 * it passes. References between restored rows (media, ideas, accounts) are
 * pointed at the new rows.
 */
export const importAll = mutation({
  args: { snapshot: v.any() },
  handler: async (ctx, { snapshot }) => {
    const me = await requireRole(ctx, "owner");
    // Never accept credentials from an uploaded snapshot either.
    const checked = validateBackup(snapshot, VALIDATORS, (t, row) => (t === "socialAccounts" ? stripSecrets(row) : row));
    if (!checked.ok) throw new ConvexError(checked.message);

    // 1. Wipe existing content (replace semantics: the owner is restoring).
    for (const t of CONTENT_TABLES) {
      const existing = await ctx.db.query(t).collect();
      for (const row of existing) await ctx.db.delete(row._id);
    }

    // 2. Re-insert, referenced tables first (BACKUP_TABLES order).
    const ids = { media: new Map<string, string>(), ideas: new Map<string, string>(), accounts: new Map<string, string>() };
    const idMap: Partial<Record<BackupTable, Map<string, string>>> = {
      mediaAssets: ids.media,
      contentIdeas: ids.ideas,
      socialAccounts: ids.accounts,
    };
    for (const t of BACKUP_TABLES) {
      for (const { oldId, doc } of checked.tables[t]) {
        const row = remapReferences(t, doc, ids);
        // A file id from another deployment means nothing here: keep the image by its URL.
        if (typeof row.storageId === "string" && !ctx.db.system.normalizeId("_storage", row.storageId)) {
          delete row.storageId;
        }
        const newId = await ctx.db.insert(t, row as never);
        if (oldId) idMap[t]?.set(oldId, newId);
      }
    }

    await writeAudit(ctx, me, {
      action: "backup.restore",
      targetType: "backup",
      summary: { key: "restored", params: { count: checked.rows } },
    });
    return { ok: true as const, inserted: checked.rows };
  },
});
