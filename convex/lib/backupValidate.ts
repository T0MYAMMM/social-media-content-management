// Backup restore validation. Pure (no Convex imports), tested in
// tests/backup-validate.test.ts. backup.importAll runs this over the whole
// snapshot before it deletes anything, so a bad file never wipes content.
//
// Rows are checked against the table validators from convex/schema.ts (passed
// in by the caller), so the rules cannot drift from the schema.

/** Content tables a backup carries, in restore order (referenced tables first). */
export const BACKUP_TABLES = [
  "socialAccounts",
  "contentIdeas",
  "mediaAssets",
  "brandProfile",
  "contentItems",
  "interactions",
] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

export const SNAPSHOT_VERSION = 2;
/** Most rows one restore may insert (a mutation also has to delete the old rows). */
export const MAX_BACKUP_ROWS = 4000;
/** Largest single row, as JSON characters. */
export const MAX_ROW_CHARS = 100_000;

// Server messages (mapped in lib/i18n/server-messages.ts; change both together).
export const BACKUP_NOT_CADENCE_MESSAGE = "This file is not a Cadence backup.";
export const backupTooLargeMessage = (max: number) => `This backup is too large to restore (more than ${max} rows).`;
export const backupBadRowMessage = (table: string, row: number) =>
  `This backup has an invalid row in ${table} (row ${row}).`;

/**
 * The parts of a Convex validator this file reads. Structural, so the real
 * validators from convex/schema.ts fit without importing Convex here.
 */
export type ValidatorLike = {
  kind: string;
  isOptional?: string;
  fields?: Record<string, ValidatorLike>;
  element?: ValidatorLike;
  members?: ValidatorLike[];
  value?: unknown;
  key?: ValidatorLike;
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** True when `value` satisfies the validator (ids are only checked to be strings). */
export function matchesValidator(validator: ValidatorLike, value: unknown): boolean {
  switch (validator.kind) {
    case "any":
      return true;
    case "string":
    case "id":
      return typeof value === "string";
    case "float64":
      return typeof value === "number";
    case "int64":
      return typeof value === "bigint";
    case "boolean":
      return typeof value === "boolean";
    case "null":
      return value === null;
    case "literal":
      return value === validator.value;
    case "array":
      return Array.isArray(value) && value.every((v) => matchesValidator(validator.element!, v));
    case "union":
      return (validator.members ?? []).some((m) => matchesValidator(m, value));
    case "record":
      return isPlainObject(value) && Object.values(value).every((v) => matchesValidator(validator.value as ValidatorLike, v));
    case "object":
      return isPlainObject(value) && matchesFields(validator.fields ?? {}, value);
    default:
      return false; // bytes and anything new: not expected in a content backup
  }
}

function matchesFields(fields: Record<string, ValidatorLike>, row: Record<string, unknown>): boolean {
  for (const key of Object.keys(row)) {
    if (!(key in fields)) return false;
  }
  for (const [name, v] of Object.entries(fields)) {
    const value = row[name];
    if (value === undefined) {
      if (v.isOptional !== "optional") return false;
      continue;
    }
    if (!matchesValidator(v, value)) return false;
  }
  return true;
}

/** A row without Convex system fields (`_id`, `_creationTime`). */
export function withoutSystemFields(row: Record<string, unknown>): Record<string, unknown> {
  const { _id, _creationTime, ...rest } = row;
  void _id;
  void _creationTime;
  return rest;
}

export type BackupRow = { oldId: string | null; doc: Record<string, unknown> };
export type ValidatedBackup =
  | { ok: true; tables: Record<BackupTable, BackupRow[]>; rows: number }
  | { ok: false; message: string };

/**
 * Check a whole snapshot: its shape, size and every row against the schema.
 * `clean` runs on each row first (backup.ts strips account tokens with it).
 */
export function validateBackup(
  snapshot: unknown,
  validators: Record<BackupTable, ValidatorLike>,
  clean: (table: BackupTable, row: Record<string, unknown>) => Record<string, unknown> = (_t, r) => r,
): ValidatedBackup {
  const fail = (message: string): ValidatedBackup => ({ ok: false, message });
  if (!isPlainObject(snapshot)) return fail(BACKUP_NOT_CADENCE_MESSAGE);
  const { snapshotVersion, tables } = snapshot;
  if (typeof snapshotVersion !== "number" || snapshotVersion < 1 || snapshotVersion > SNAPSHOT_VERSION) {
    return fail(BACKUP_NOT_CADENCE_MESSAGE);
  }
  if (!isPlainObject(tables)) return fail(BACKUP_NOT_CADENCE_MESSAGE);
  const names = Object.keys(tables);
  if (names.length === 0 || names.some((n) => !(BACKUP_TABLES as readonly string[]).includes(n))) {
    return fail(BACKUP_NOT_CADENCE_MESSAGE);
  }

  let rows = 0;
  for (const name of names) {
    const list = tables[name];
    if (!Array.isArray(list)) return fail(BACKUP_NOT_CADENCE_MESSAGE);
    rows += list.length;
  }
  if (rows > MAX_BACKUP_ROWS) return fail(backupTooLargeMessage(MAX_BACKUP_ROWS));

  const out = Object.fromEntries(BACKUP_TABLES.map((t) => [t, [] as BackupRow[]])) as Record<BackupTable, BackupRow[]>;
  for (const table of BACKUP_TABLES) {
    const list = (tables[table] ?? []) as unknown[];
    for (let i = 0; i < list.length; i++) {
      const raw = list[i];
      const bad = () => fail(backupBadRowMessage(table, i + 1));
      if (!isPlainObject(raw)) return bad();
      if (JSON.stringify(raw).length > MAX_ROW_CHARS) return bad();
      const doc = clean(table, withoutSystemFields(raw));
      if (!matchesValidator({ kind: "object", fields: validators[table].fields }, doc)) return bad();
      out[table].push({ oldId: typeof raw._id === "string" ? raw._id : null, doc });
    }
  }
  return { ok: true, tables: out, rows };
}

/**
 * Point references at the restored rows: contentItems.mediaAssetIds / ideaId
 * and interactions.accountId hold the old ids. References to rows that are not
 * in the backup are dropped.
 */
export function remapReferences(
  table: BackupTable,
  doc: Record<string, unknown>,
  ids: { media: Map<string, string>; ideas: Map<string, string>; accounts: Map<string, string> },
): Record<string, unknown> {
  if (table === "contentItems") {
    const next = { ...doc };
    const media = Array.isArray(doc.mediaAssetIds) ? (doc.mediaAssetIds as string[]) : [];
    next.mediaAssetIds = media.map((id) => ids.media.get(id)).filter((id): id is string => !!id);
    if (typeof doc.ideaId === "string") {
      const idea = ids.ideas.get(doc.ideaId);
      if (idea) next.ideaId = idea;
      else delete next.ideaId;
    }
    return next;
  }
  if (table === "interactions" && typeof doc.accountId === "string") {
    const next = { ...doc };
    const account = ids.accounts.get(doc.accountId);
    if (account) next.accountId = account;
    else delete next.accountId;
    return next;
  }
  return doc;
}
