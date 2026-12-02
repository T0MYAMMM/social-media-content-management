/** Content tables a Cadence backup carries (convex/backup.ts CONTENT_TABLES). */
export const BACKUP_TABLES = [
  "socialAccounts",
  "contentIdeas",
  "contentItems",
  "mediaAssets",
  "interactions",
  "brandProfile",
] as const;

export type BackupSnapshot = {
  snapshotVersion: number;
  exportedAt?: number;
  tables: Record<string, unknown[]>;
};

/**
 * Parse a backup file and count its rows. Returns null unless it looks like a
 * Cadence export: the server restore wipes content before inserting, so a
 * wrong file must never reach it.
 */
export function parseBackup(text: string): { snapshot: BackupSnapshot; rows: number } | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const { snapshotVersion, tables } = data as Record<string, unknown>;
  if (typeof snapshotVersion !== "number" || !tables || typeof tables !== "object" || Array.isArray(tables)) {
    return null;
  }
  const record = tables as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 0 || keys.some((k) => !(BACKUP_TABLES as readonly string[]).includes(k))) return null;
  let rows = 0;
  for (const k of keys) {
    const list = record[k];
    if (!Array.isArray(list) || list.some((row) => !row || typeof row !== "object" || Array.isArray(row))) return null;
    rows += list.length;
  }
  return { snapshot: data as BackupSnapshot, rows };
}

/** File name for a backup taken at `ts`, e.g. cadence-backup-2026-12-02.json. */
export function backupFileName(ts: number): string {
  return `cadence-backup-${new Date(ts).toISOString().slice(0, 10)}.json`;
}
