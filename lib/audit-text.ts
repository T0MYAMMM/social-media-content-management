import { AUDIT_ACTIONS, REDACTED, type AuditAction, type AuditSeverity } from "../convex/lib/audit";
import { isAuditSummaryKey, type AuditSummaryParams } from "../convex/lib/auditSummary";
import type { Dictionary } from "./i18n/dictionaries";
import { fmt, type Formatter } from "./i18n/format";
import { translateServerMessage } from "./i18n/server-messages";

// The server writes audit summaries, labels and field names in English (they
// are stored with the entry). These helpers show them in the reader's
// language; anything unrecognised is shown as stored.

type A = Dictionary["audit"];
type Role = keyof Dictionary["roles"];
type Stage = keyof Dictionary["stages"];
type Format = keyof Dictionary["formats"];

const ROLE = "(owner|admin|editor|viewer)";
const PLATFORMS: Record<string, string> = { instagram: "Instagram", threads: "Threads" };

const isKey = <T extends object>(obj: T, key: string): key is Extract<keyof T, string> =>
  Object.prototype.hasOwnProperty.call(obj, key);

export type AuditGroup = keyof A["groups"];

/** Which filter group an action belongs to. */
export function auditGroup(action: string): AuditGroup {
  const prefix = action.split(".")[0];
  if (prefix === "content") return "content";
  if (prefix === "social") return "social";
  if (prefix === "member" || prefix === "ownership" || prefix === "invite") return "members";
  if (prefix === "auth") return "signIn";
  return "workspace";
}

export function isKnownAction(action: string): action is AuditAction {
  return isKey(AUDIT_ACTIONS, action);
}

/** The action's name in the reader's language ("content.publish" -> actions.content.publish). */
export function actionLabel(action: string, t: Dictionary): string {
  const [group, name] = action.split(".");
  if (!group || !name || !isKey(t.audit.actions, group)) return action;
  const names: Record<string, string> = t.audit.actions[group];
  return isKey(names, name) ? names[name] : action;
}

export function severityLabel(severity: AuditSeverity, t: Dictionary): string {
  return t.audit.severities[severity];
}

/** "System" and "Removed member" are written by the server for non-users. */
export function actorLabel(label: string, t: Dictionary): string {
  if (label === "System") return t.audit.system;
  if (label === "Removed member") return t.audit.removedMember;
  return label;
}

const FIXED_TARGETS: Record<string, keyof A["targets"]> = {
  "Workspace settings": "settings",
  "Brand profile": "brand",
  "AI configuration": "aiConfig",
  "Content backup": "backup",
};

/** The target's label, or its type when the entry has no label. */
export function targetLabel(target: { type: string; label: string | null }, t: Dictionary): string {
  const { label, type } = target;
  if (label) {
    if (isKey(FIXED_TARGETS, label)) return t.audit.targets[FIXED_TARGETS[label]];
    // Social accounts: "instagram @handle".
    const social = /^(instagram|threads) (@.*)$/.exec(label);
    if (social) return `${PLATFORMS[social[1]]} ${social[2]}`;
    return label;
  }
  return isKey(t.audit.targets, type) ? t.audit.targets[type] : type;
}

const roleName = (role: string, t: Dictionary) => (isKey(t.roles, role) ? t.roles[role as Role] : role);

const platformName = (platform: string) => PLATFORMS[platform] ?? platform;
const formatName = (format: string, t: Dictionary) => (isKey(t.formats, format) ? t.formats[format as Format] : format);
const stageName = (stage: string, t: Dictionary) => (isKey(t.stages, stage) ? t.stages[stage as Stage] : stage);

/**
 * A structured summary (`summaryKey` + `summaryParams`) in the reader's
 * language, or null when the key is unknown to this build.
 */
export function keyedSummaryText(
  key: string,
  params: AuditSummaryParams,
  t: Dictionary,
  f: Formatter,
): string | null {
  if (!isAuditSummaryKey(key)) return null;
  const s = t.audit.summaries;
  const str = (name: string) => String(params[name] ?? "");
  const num = (name: string) => Number(params[name] ?? 0);
  switch (key) {
    case "passwordOthers":
    case "password":
    case "signedOutOne":
    case "joinedWithKey":
    case "claimedOwnership":
      return s[key];
    case "signedOutOthers":
    case "restored":
      return f.plural(num("count"), s[key]);
    case "removedRole":
    case "invitedAs":
    case "revokedInvite":
    case "joinedAs":
      return fmt(s[key], { role: roleName(str("role"), t) });
    case "nowAdmin":
      return fmt(s.nowAdmin, { name: str("name") });
    case "deletedItem":
      return fmt(s.deletedItem, {
        platform: platformName(str("platform")),
        format: formatName(str("format"), t),
        stage: stageName(str("stage"), t),
      });
    case "serverMessage":
      return str("message") ? translateServerMessage(str("message"), t) : null;
  }
}

/**
 * An entry's summary for display: from its key when it has one, otherwise
 * from the stored English text (entries written before keys existed).
 */
export function entrySummaryText(
  entry: { summary: string | null; summaryKey?: string | null; summaryParams?: AuditSummaryParams | null },
  t: Dictionary,
  f: Formatter,
): string | null {
  if (entry.summaryKey) {
    const text = keyedSummaryText(entry.summaryKey, entry.summaryParams ?? {}, t, f);
    if (text !== null) return text;
  }
  return summaryText(entry.summary, t, f);
}

/** Legacy fallback: an English summary matched back to the reader's language. */
export function summaryText(summary: string | null, t: Dictionary, f: Formatter): string | null {
  if (!summary) return null;
  const s = t.audit.summaries;
  const exact: Record<string, string> = {
    "Password changed; other sessions signed out": s.passwordOthers,
    "Password changed": s.password,
    "Signed out one session": s.signedOutOne,
    "Joined with the signup key": s.joinedWithKey,
    "Claimed ownership": s.claimedOwnership,
  };
  if (isKey(exact, summary)) return exact[summary];

  let m = new RegExp(`^Removed ${ROLE}$`).exec(summary);
  if (m) return fmt(s.removedRole, { role: roleName(m[1], t) });
  m = new RegExp(`^Invited as ${ROLE}$`).exec(summary);
  if (m) return fmt(s.invitedAs, { role: roleName(m[1], t) });
  m = new RegExp(`^Revoked ${ROLE} invite$`).exec(summary);
  if (m) return fmt(s.revokedInvite, { role: roleName(m[1], t) });
  m = new RegExp(`^Joined as ${ROLE}$`).exec(summary);
  if (m) return fmt(s.joinedAs, { role: roleName(m[1], t) });
  m = /^(.+) is now an admin$/.exec(summary);
  if (m) return fmt(s.nowAdmin, { name: m[1] });
  m = /^Replaced content with a snapshot \((\d+) rows\)$/.exec(summary);
  if (m) return f.plural(Number(m[1]), s.restored);
  m = /^Signed out (\d+) other sessions?$/.exec(summary);
  if (m) return f.plural(Number(m[1]), s.signedOutOthers);
  m = /^(instagram|threads) (\w+), was (\w+)$/.exec(summary);
  if (m) {
    const [, platform, format, stage] = m;
    return fmt(s.deletedItem, {
      platform: PLATFORMS[platform],
      format: isKey(t.formats, format) ? t.formats[format as Format] : format,
      stage: isKey(t.stages, stage) ? t.stages[stage as Stage] : stage,
    });
  }
  return translateServerMessage(summary, t);
}

const FIELD_ALIASES: Record<string, keyof A["fields"]> = {
  "previous owner role": "previousOwnerRole",
  "new owner role": "newOwnerRole",
};

// The field names the server records; labels come from the reader's dictionary.
const FIELD_KEYS: Record<keyof A["fields"], true> = {
  role: true, previousOwnerRole: true, newOwnerRole: true, stage: true, scheduledAt: true,
  siteName: true, tagline: true, ownerName: true, contactEmail: true, brandColor: true,
  themeDefault: true, logoUrl: true, faviconUrl: true, brandName: true, voice: true,
  pillars: true, audience: true, goals: true, dos: true, donts: true, tone: true,
  model: true, systemOverlay: true, temperature: true, retrievalEnabled: true, onboardedAt: true,
  url: true, description: true, events: true, active: true, pausedReason: true,
};

function fieldKey(field: string): keyof A["fields"] | null {
  if (isKey(FIELD_ALIASES, field)) return FIELD_ALIASES[field];
  return isKey(FIELD_KEYS, field) ? field : null;
}

/** A changed field's name in the reader's language. */
export function fieldLabel(field: string, t: Dictionary): string {
  const key = fieldKey(field);
  return key ? t.audit.fields[key] : field;
}

/**
 * A before/after value for display: role, stage, theme and on/off values are
 * translated, dates formatted, string lists joined. Null means "empty".
 */
export function valueText(field: string, value: string | undefined, t: Dictionary, f: Formatter): string | null {
  if (value === undefined || value === "") return null;
  if (value === REDACTED) return t.audit.hidden;
  const key = fieldKey(field);
  if (key === "role" || key === "previousOwnerRole" || key === "newOwnerRole") return roleName(value, t);
  if (key === "stage") return isKey(t.stages, value) ? t.stages[value as Stage] : value;
  if (key === "themeDefault" && (value === "light" || value === "dark" || value === "system")) return t.theme[value];
  if (key === "retrievalEnabled" || key === "active") return value === "true" ? t.audit.on : value === "false" ? t.audit.off : value;
  if (key === "pausedReason") return translateServerMessage(value, t);
  if (key === "scheduledAt" || key === "onboardedAt") {
    const ts = /^\d+$/.test(value) ? Number(value) : Date.parse(value);
    if (Number.isFinite(ts)) return f.dateTime(ts, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  }
  if (value.startsWith("[")) {
    try {
      const list: unknown = JSON.parse(value);
      if (Array.isArray(list) && list.every((x) => typeof x === "string")) return list.length ? list.join(", ") : null;
    } catch {
      // A truncated list stays as stored.
    }
  }
  return value;
}
