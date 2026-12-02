import { describe, expect, it } from "vitest";
import {
  AUDIT_ACTIONS,
  AUDIT_PAGE_SIZE_MAX,
  AUDIT_SCAN_CAP,
  MAX_CHANGES,
  MAX_VALUE_LENGTH,
  REDACTED,
  cleanText,
  formatValue,
  isAuditAction,
  isSecretField,
  pageTotals,
  pageWindow,
  summarizeChanges,
} from "../convex/lib/audit";

describe("summarizeChanges", () => {
  it("lists only the fields that changed, with before and after", () => {
    const changes = summarizeChanges({ siteName: "Old", tagline: "Same" }, { siteName: "New", tagline: "Same" });
    expect(changes).toEqual([{ field: "siteName", before: "Old", after: "New" }]);
  });

  it("treats a missing row as an empty before", () => {
    expect(summarizeChanges(null, { voice: "Warm" })).toEqual([{ field: "voice", before: undefined, after: "Warm" }]);
  });

  it("skips fields not being set and system fields", () => {
    expect(summarizeChanges({ a: "x" }, { a: undefined, _id: "abc", _creationTime: 1 })).toEqual([]);
  });

  it("never stores the value of a secret-looking field", () => {
    const changes = summarizeChanges(
      { accessToken: "old-token", apiKey: "sk-old" },
      { accessToken: "new-token", apiKey: "sk-new", password: "hunter22", inviteCode: "abc", tokenHash: "f00" },
    );
    expect(changes.map((c) => c.field)).toEqual(["accessToken", "apiKey", "password", "inviteCode", "tokenHash"]);
    for (const c of changes) {
      expect(c).toEqual({ field: c.field, after: REDACTED });
    }
    const flat = JSON.stringify(changes);
    for (const secret of ["old-token", "new-token", "sk-old", "sk-new", "hunter22", "abc", "f00"]) {
      expect(flat).not.toContain(secret);
    }
  });

  it("does not redact ordinary fields", () => {
    for (const field of ["siteName", "contactEmail", "analyticsId", "systemOverlay", "role", "scheduledAt", "brandColor"]) {
      expect(isSecretField(field)).toBe(false);
    }
  });

  it("truncates long values and serialises arrays", () => {
    const long = "x".repeat(500);
    const [change] = summarizeChanges({}, { systemOverlay: long });
    expect(change.after!.length).toBe(MAX_VALUE_LENGTH);
    expect(change.after!.endsWith("…")).toBe(true);
    expect(summarizeChanges({ pillars: ["a"] }, { pillars: ["a", "b"] })).toEqual([
      { field: "pillars", before: '["a"]', after: '["a","b"]' },
    ]);
  });

  it("caps the number of fields kept", () => {
    const after = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${i}`, i]));
    expect(summarizeChanges({}, after)).toHaveLength(MAX_CHANGES);
  });
});

describe("formatValue / cleanText", () => {
  it("keeps undefined and null out of entries", () => {
    expect(formatValue(undefined)).toBeUndefined();
    expect(formatValue(null)).toBeUndefined();
    expect(formatValue(0)).toBe("0");
    expect(formatValue(false)).toBe("false");
  });

  it("flattens whitespace and drops empty text", () => {
    expect(cleanText("  a\n\n b  ")).toBe("a b");
    expect(cleanText("   ")).toBeUndefined();
    expect(cleanText(undefined)).toBeUndefined();
  });
});

describe("audit actions", () => {
  it("knows its catalogue and severities", () => {
    expect(isAuditAction("content.publish")).toBe(true);
    expect(isAuditAction("toString")).toBe(false);
    expect(isAuditAction("content.nope")).toBe(false);
    expect(AUDIT_ACTIONS["ownership.transfer"]).toBe("alert");
    expect(AUDIT_ACTIONS["member.remove"]).toBe("alert");
    expect(AUDIT_ACTIONS["content.delete"]).toBe("warn");
  });
});

describe("numbered pagination", () => {
  it("normalises page and size", () => {
    expect(pageWindow(undefined, undefined)).toEqual({ page: 1, pageSize: 25, start: 0, end: 25 });
    expect(pageWindow(3, 10)).toEqual({ page: 3, pageSize: 10, start: 20, end: 30 });
    expect(pageWindow(0, 0)).toEqual({ page: 1, pageSize: 1, start: 0, end: 1 });
    expect(pageWindow(2.7, 1000).pageSize).toBe(AUDIT_PAGE_SIZE_MAX);
    expect(pageWindow(2.7, 10).page).toBe(2);
  });

  it("counts pages exactly below the cap", () => {
    expect(pageTotals(0, 25)).toEqual({ total: 0, capped: false, totalPages: 1 });
    expect(pageTotals(25, 25)).toEqual({ total: 25, capped: false, totalPages: 1 });
    expect(pageTotals(26, 25)).toEqual({ total: 26, capped: false, totalPages: 2 });
  });

  it("flags totals past the scan cap", () => {
    expect(pageTotals(AUDIT_SCAN_CAP + 1, 25)).toEqual({
      total: AUDIT_SCAN_CAP,
      capped: true,
      totalPages: Math.ceil(AUDIT_SCAN_CAP / 25),
    });
  });
});
