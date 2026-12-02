import { describe, expect, it } from "vitest";
import { en } from "../lib/i18n/en";
import { id } from "../lib/i18n/id";
import {
  AUDIT_SUMMARY_PARAMS,
  englishSummary,
  fieldKey,
  isAuditSummaryKey,
  legacySummary,
  type AuditSummary,
  type AuditSummaryKey,
} from "../convex/lib/auditSummary";

const KEYS = Object.keys(AUDIT_SUMMARY_PARAMS) as AuditSummaryKey[];

/** Placeholder names used in a dictionary string (plural forms included). */
function placeholders(entry: unknown): string[] {
  const text = typeof entry === "string" ? entry : JSON.stringify(entry);
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
}

describe("audit summary keys", () => {
  it("has a dictionary entry for every key (except serverMessage) in both languages", () => {
    for (const key of KEYS) {
      if (key === "serverMessage") continue;
      for (const dict of [en, id]) {
        const entry = (dict.audit.summaries as Record<string, unknown>)[key];
        expect(entry, `${key}`).toBeDefined();
        // Every placeholder the dictionary uses is a declared param.
        for (const name of placeholders(entry)) {
          expect(AUDIT_SUMMARY_PARAMS[key] as readonly string[]).toContain(name);
        }
      }
    }
  });

  it("recognises keys", () => {
    expect(isAuditSummaryKey("invitedAs")).toBe(true);
    expect(isAuditSummaryKey("nope")).toBe(false);
    expect(isAuditSummaryKey(undefined)).toBe(false);
  });
});

describe("legacySummary", () => {
  it("maps the English text written by older entries back to keys", () => {
    expect(legacySummary("Password changed")).toEqual({ key: "password", params: {} });
    expect(legacySummary("Invited as editor")).toEqual({ key: "invitedAs", params: { role: "editor" } });
    expect(legacySummary("Revoked viewer invite")).toEqual({ key: "revokedInvite", params: { role: "viewer" } });
    expect(legacySummary("Ana is now an admin")).toEqual({ key: "nowAdmin", params: { name: "Ana" } });
    expect(legacySummary("Signed out 3 other sessions")).toEqual({ key: "signedOutOthers", params: { count: 3 } });
    expect(legacySummary("Replaced content with a snapshot (12 rows)")).toEqual({ key: "restored", params: { count: 12 } });
    expect(legacySummary("instagram carousel, was scheduled")).toEqual({
      key: "deletedItem",
      params: { platform: "instagram", format: "carousel", stage: "scheduled" },
    });
  });

  it("treats anything else as a server message, and empty as nothing", () => {
    expect(legacySummary("Instagram token expired. Reconnect the account.")).toEqual({
      key: "serverMessage",
      params: { message: "Instagram token expired. Reconnect the account." },
    });
    expect(legacySummary(undefined)).toBeNull();
    expect(legacySummary("")).toBeNull();
  });

  it("round-trips with the English text new entries store", () => {
    const samples: AuditSummary[] = [
      { key: "passwordOthers", params: {} },
      { key: "signedOutOne", params: {} },
      { key: "signedOutOthers", params: { count: 1 } },
      { key: "joinedWithKey", params: {} },
      { key: "claimedOwnership", params: {} },
      { key: "removedRole", params: { role: "admin" } },
      { key: "joinedAs", params: { role: "viewer" } },
      { key: "restored", params: { count: 4 } },
      { key: "deletedItem", params: { platform: "threads", format: "thread", stage: "production" } },
    ];
    for (const s of samples) expect(legacySummary(englishSummary(s))).toEqual(s);
  });
});

describe("fieldKey", () => {
  it("maps old English field names and keeps keys", () => {
    expect(fieldKey("previous owner role")).toBe("previousOwnerRole");
    expect(fieldKey("new owner role")).toBe("newOwnerRole");
    expect(fieldKey("siteName")).toBe("siteName");
  });
});
