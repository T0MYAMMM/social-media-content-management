// Structured audit summaries. Pure (no Convex imports), tested in
// tests/audit-summary.test.ts.
//
// Each entry stores a summary key plus params, so the UI renders it through the
// dictionary (`audit.summaries.<key>` in lib/i18n/*.ts) instead of matching
// English text. The English text is still stored as `summary` for readers
// that predate the keys. Entries written before the keys existed are mapped
// back to a key by `legacySummary` when they are read.

/** Every summary key with the params it takes (the dictionary uses the same names). */
export const AUDIT_SUMMARY_PARAMS = {
  passwordOthers: [],
  password: [],
  signedOutOne: [],
  signedOutOthers: ["count"],
  joinedWithKey: [],
  claimedOwnership: [],
  removedRole: ["role"],
  invitedAs: ["role"],
  revokedInvite: ["role"],
  joinedAs: ["role"],
  nowAdmin: ["name"],
  restored: ["count"],
  deletedItem: ["platform", "format", "stage"],
  /** A server message (e.g. a publish failure); the UI translates `message` like any server error. */
  serverMessage: ["message"],
} as const satisfies Record<string, readonly string[]>;

export type AuditSummaryKey = keyof typeof AUDIT_SUMMARY_PARAMS;
export type AuditSummaryParams = Record<string, string | number>;
export type AuditSummary = { key: AuditSummaryKey; params: AuditSummaryParams };

export function isAuditSummaryKey(value: unknown): value is AuditSummaryKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(AUDIT_SUMMARY_PARAMS, value);
}

/** Field names some older entries stored as English words. */
const LEGACY_FIELDS: Record<string, string> = {
  "previous owner role": "previousOwnerRole",
  "new owner role": "newOwnerRole",
};

/** A change's field as a key (old English names mapped, everything else unchanged). */
export function fieldKey(field: string): string {
  return LEGACY_FIELDS[field] ?? field;
}

const plural = (n: number, one: string, other: string) => (n === 1 ? one : other);

/** The English text stored next to the key (what older readers display). */
export function englishSummary({ key, params }: AuditSummary): string {
  const p = (name: string) => String(params[name] ?? "");
  switch (key) {
    case "passwordOthers":
      return "Password changed; other sessions signed out";
    case "password":
      return "Password changed";
    case "signedOutOne":
      return "Signed out one session";
    case "signedOutOthers": {
      const n = Number(params.count ?? 0);
      return `Signed out ${n} other ${plural(n, "session", "sessions")}`;
    }
    case "joinedWithKey":
      return "Joined with the signup key";
    case "claimedOwnership":
      return "Claimed ownership";
    case "removedRole":
      return `Removed ${p("role")}`;
    case "invitedAs":
      return `Invited as ${p("role")}`;
    case "revokedInvite":
      return `Revoked ${p("role")} invite`;
    case "joinedAs":
      return `Joined as ${p("role")}`;
    case "nowAdmin":
      return `${p("name")} is now an admin`;
    case "restored":
      return `Replaced content with a snapshot (${p("count")} rows)`;
    case "deletedItem":
      return `${p("platform")} ${p("format")}, was ${p("stage")}`;
    case "serverMessage":
      return p("message");
  }
}

const ROLE = "(owner|admin|editor|viewer)";
const EXACT: Record<string, AuditSummaryKey> = {
  "Password changed; other sessions signed out": "passwordOthers",
  "Password changed": "password",
  "Signed out one session": "signedOutOne",
  "Joined with the signup key": "joinedWithKey",
  "Claimed ownership": "claimedOwnership",
};
const PATTERNS: { re: RegExp; key: AuditSummaryKey; names: string[]; numeric?: boolean }[] = [
  { re: new RegExp(`^Removed ${ROLE}$`), key: "removedRole", names: ["role"] },
  { re: new RegExp(`^Invited as ${ROLE}$`), key: "invitedAs", names: ["role"] },
  { re: new RegExp(`^Revoked ${ROLE} invite$`), key: "revokedInvite", names: ["role"] },
  { re: new RegExp(`^Joined as ${ROLE}$`), key: "joinedAs", names: ["role"] },
  { re: /^(.+) is now an admin$/, key: "nowAdmin", names: ["name"] },
  { re: /^Replaced content with a snapshot \((\d+) rows\)$/, key: "restored", names: ["count"], numeric: true },
  { re: /^Signed out (\d+) other sessions?$/, key: "signedOutOthers", names: ["count"], numeric: true },
  { re: /^(instagram|threads) (\w+), was (\w+)$/, key: "deletedItem", names: ["platform", "format", "stage"] },
];

/**
 * Key and params for a summary written before keys were stored. Text that
 * matches no known summary (publish failures, mostly) becomes `serverMessage`.
 */
export function legacySummary(text: string | null | undefined): AuditSummary | null {
  if (!text) return null;
  if (Object.prototype.hasOwnProperty.call(EXACT, text)) return { key: EXACT[text], params: {} };
  for (const { re, key, names, numeric } of PATTERNS) {
    const m = re.exec(text);
    if (!m) continue;
    const params: AuditSummaryParams = {};
    names.forEach((name, i) => {
      params[name] = numeric ? Number(m[i + 1]) : m[i + 1];
    });
    return { key, params };
  }
  return { key: "serverMessage", params: { message: text } };
}
