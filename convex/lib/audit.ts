// Audit log helpers. Pure (no Convex imports): the action catalogue, change
// summaries with secret redaction, and the numbered-page maths. Writing lives
// in lib/auditWrite.ts, reading in audit.ts. Tested in tests/audit.test.ts.

export type AuditSeverity = "info" | "warn" | "alert";

/** Every action Cadence records, with its default severity. */
export const AUDIT_ACTIONS = {
  "content.publish": "info",
  "content.publishFailed": "warn",
  "content.schedule": "info",
  "content.unschedule": "info",
  "content.delete": "warn",
  "content.markPublished": "info",
  "social.add": "info",
  "social.connect": "info",
  "social.disconnect": "warn",
  "social.remove": "warn",
  "settings.update": "info",
  "brand.update": "info",
  "aiConfig.update": "info",
  "webhook.create": "info",
  "webhook.update": "info",
  "webhook.toggle": "info",
  "webhook.rotateSecret": "warn",
  "webhook.delete": "warn",
  "backup.restore": "alert",
  "member.join": "info",
  "member.roleChange": "warn",
  "member.remove": "alert",
  "ownership.transfer": "alert",
  "invite.create": "info",
  "invite.revoke": "warn",
  "invite.accept": "info",
  "auth.passwordChange": "warn",
  "auth.sessionRevoke": "warn",
} as const satisfies Record<string, AuditSeverity>;

export type AuditAction = keyof typeof AUDIT_ACTIONS;
export const AUDIT_ACTION_NAMES = Object.keys(AUDIT_ACTIONS) as AuditAction[];

export function isAuditAction(value: unknown): value is AuditAction {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(AUDIT_ACTIONS, value);
}

export type AuditChange = { field: string; before?: string; after?: string };

/** Field names whose values never go into the log (tokens, keys, passwords, codes). */
const SECRET_FIELD = /token|secret|password|passwd|apikey|api_key|key$|^key|code|hash|credential|authorization|cookie|signature/i;
export const REDACTED = "[redacted]";
export const MAX_VALUE_LENGTH = 120;
export const MAX_CHANGES = 12;

export function isSecretField(field: string): boolean {
  return SECRET_FIELD.test(field);
}

/** One value as a short display string (undefined stays undefined). */
export function formatValue(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (text === undefined) return undefined;
  return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH - 1)}…` : text;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Before/after summary of the fields that actually changed. Secret-looking
 * fields keep only the fact that they changed; long values are truncated and
 * at most MAX_CHANGES fields are kept, so entries stay small.
 */
export function summarizeChanges(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown>,
  fields: string[] = Object.keys(after),
): AuditChange[] {
  const changes: AuditChange[] = [];
  for (const field of fields) {
    if (field.startsWith("_")) continue;
    const prev = before?.[field];
    const next = after[field];
    if (next === undefined || same(prev, next)) continue;
    if (isSecretField(field)) {
      changes.push({ field, after: REDACTED });
    } else {
      changes.push({ field, before: formatValue(prev), after: formatValue(next) });
    }
    if (changes.length >= MAX_CHANGES) break;
  }
  return changes;
}

/** Clean a free-text summary or label: trimmed, single line, capped. */
export function cleanText(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const flat = text.replace(/\s+/g, " ").trim();
  return flat ? formatValue(flat) : undefined;
}

// ---- Numbered pagination --------------------------------------------------

export const AUDIT_PAGE_SIZE_DEFAULT = 25;
export const AUDIT_PAGE_SIZE_MAX = 100;
/** Newest matching entries a page query will look at (see audit.ts `list`). */
export const AUDIT_SCAN_CAP = 1000;

export type PageWindow = { page: number; pageSize: number; start: number; end: number };

/** Normalise page/pageSize and return the slice to read: [start, end). */
export function pageWindow(page: number | undefined, pageSize: number | undefined): PageWindow {
  const size = Math.min(AUDIT_PAGE_SIZE_MAX, Math.max(1, Math.floor(pageSize ?? AUDIT_PAGE_SIZE_DEFAULT)));
  const p = Math.max(1, Math.floor(page ?? 1));
  const start = (p - 1) * size;
  return { page: p, pageSize: size, start, end: start + size };
}

/** Totals for the page bar. `capped` means there are more than `cap` matches. */
export function pageTotals(matched: number, pageSize: number, cap: number = AUDIT_SCAN_CAP) {
  const capped = matched > cap;
  const total = Math.min(matched, cap);
  return { total, capped, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}
