import { describe, expect, it } from "vitest";
import { en } from "../lib/i18n/en";
import { id } from "../lib/i18n/id";
import { createFormatter } from "../lib/i18n/format";
import { AUDIT_ACTION_NAMES } from "../convex/lib/audit";
import { AUDIT_SUMMARY_PARAMS, englishSummary, type AuditSummaryKey } from "../convex/lib/auditSummary";
import {
  actionLabel,
  actorLabel,
  auditGroup,
  entrySummaryText,
  keyedSummaryText,
  fieldLabel,
  summaryText,
  targetLabel,
  valueText,
} from "../lib/audit-text";

const fEn = createFormatter("en");
const fId = createFormatter("id");

describe("audit action names", () => {
  it("has a name for every action the server records, in both languages", () => {
    for (const action of AUDIT_ACTION_NAMES) {
      expect(actionLabel(action, en)).not.toBe(action);
      expect(actionLabel(action, id)).not.toBe(action);
    }
  });

  it("groups actions for the filter menu", () => {
    expect(auditGroup("content.publish")).toBe("content");
    expect(auditGroup("social.connect")).toBe("social");
    expect(auditGroup("ownership.transfer")).toBe("members");
    expect(auditGroup("invite.create")).toBe("members");
    expect(auditGroup("auth.passwordChange")).toBe("signIn");
    expect(auditGroup("backup.restore")).toBe("workspace");
  });
});

describe("keyed summaries", () => {
  it("renders every summary key in both languages without placeholders left over", () => {
    const params = { role: "editor", count: 2, name: "Ana", platform: "threads", format: "text", stage: "failed", message: "Pick at least one event." };
    for (const key of Object.keys(AUDIT_SUMMARY_PARAMS) as AuditSummaryKey[]) {
      for (const [dict, f] of [[en, fEn], [id, fId]] as const) {
        const text = keyedSummaryText(key, params, dict, f);
        expect(text, key).toBeTruthy();
        expect(text, key).not.toMatch(/\{\w+\}/);
      }
    }
  });

  it("translates params and plurals from the key", () => {
    expect(keyedSummaryText("removedRole", { role: "editor" }, id, fId)).toBe("Dikeluarkan sebagai Editor");
    expect(keyedSummaryText("restored", { count: 1 }, en, fEn)).toBe("Content replaced with a backup (1 row)");
    expect(keyedSummaryText("signedOutOthers", { count: 3 }, en, fEn)).toBe("Signed out 3 other sessions");
    expect(keyedSummaryText("deletedItem", { platform: "instagram", format: "carousel", stage: "scheduled" }, en, fEn)).toBe(
      "Carousel on Instagram, was Scheduled",
    );
    expect(keyedSummaryText("serverMessage", { message: "Text is over 500 characters." }, id, fId)).toBe(
      id.server.textTooLong.replace("{limit}", "500"),
    );
    expect(keyedSummaryText("notAKey", {}, en, fEn)).toBeNull();
  });

  it("agrees with the legacy text for every key", () => {
    const params = { role: "admin", count: 4, name: "Ana", platform: "instagram", format: "reel", stage: "published", message: "Something new" };
    for (const key of Object.keys(AUDIT_SUMMARY_PARAMS) as AuditSummaryKey[]) {
      expect(keyedSummaryText(key, params, id, fId), key).toBe(summaryText(englishSummary({ key, params }), id, fId));
    }
  });

  it("prefers the key and falls back to the stored text", () => {
    expect(entrySummaryText({ summary: "Removed editor", summaryKey: "joinedAs", summaryParams: { role: "viewer" } }, en, fEn)).toBe(
      "Joined as Viewer",
    );
    expect(entrySummaryText({ summary: "Removed editor", summaryKey: null, summaryParams: null }, en, fEn)).toBe("Removed as Editor");
    expect(entrySummaryText({ summary: "Removed editor", summaryKey: "fromTheFuture", summaryParams: {} }, en, fEn)).toBe(
      "Removed as Editor",
    );
    expect(entrySummaryText({ summary: null }, en, fEn)).toBeNull();
  });
});

describe("summaryText (legacy entries)", () => {
  it("translates the server's fixed and patterned summaries", () => {
    expect(summaryText("Removed editor", id, fId)).toBe("Dikeluarkan sebagai Editor");
    expect(summaryText("Invited as viewer", id, fId)).toBe("Diundang sebagai Pelihat");
    expect(summaryText("Revoked admin invite", en, fEn)).toBe("Admin invite revoked");
    expect(summaryText("Joined as viewer", en, fEn)).toBe("Joined as Viewer");
    expect(summaryText("Ana is now an admin", id, fId)).toBe("Ana sekarang admin");
    expect(summaryText("Replaced content with a snapshot (1 rows)", en, fEn)).toBe("Content replaced with a backup (1 row)");
    expect(summaryText("Signed out 3 other sessions", en, fEn)).toBe("Signed out 3 other sessions");
    expect(summaryText("Signed out 1 other session", id, fId)).toBe("1 sesi lain diakhiri");
    expect(summaryText("Password changed", id, fId)).toBe("Kata sandi diganti");
    expect(summaryText("instagram carousel, was scheduled", en, fEn)).toBe("Carousel on Instagram, was Scheduled");
  });

  it("passes publish failures through the server messages and keeps unknown text", () => {
    expect(summaryText("Text is over 500 characters.", id, fId)).toBe(id.server.textTooLong.replace("{limit}", "500"));
    expect(summaryText("Something new", en, fEn)).toBe("Something new");
    expect(summaryText(null, en, fEn)).toBeNull();
  });
});

describe("labels", () => {
  it("translates fixed actors and targets", () => {
    expect(actorLabel("System", id)).toBe("Sistem");
    expect(actorLabel("Removed member", en)).toBe("Removed member");
    expect(actorLabel("Ana", en)).toBe("Ana");
    expect(targetLabel({ type: "settings", label: "Workspace settings" }, id)).toBe("Pengaturan ruang kerja");
    expect(targetLabel({ type: "socialAccount", label: "threads @cadence" }, en)).toBe("Threads @cadence");
    expect(targetLabel({ type: "content", label: null }, en)).toBe("Post");
    expect(targetLabel({ type: "content", label: "Launch week" }, en)).toBe("Launch week");
  });

  it("translates field names and values", () => {
    expect(fieldLabel("new owner role", en)).toBe("New owner's role");
    expect(fieldLabel("siteName", id)).toBe("Nama ruang kerja");
    expect(fieldLabel("unknownField", en)).toBe("unknownField");
    expect(valueText("role", "viewer", id, fId)).toBe("Pelihat");
    expect(valueText("stage", "published", en, fEn)).toBe("Published");
    expect(valueText("retrievalEnabled", "false", en, fEn)).toBe("Off");
    expect(valueText("active", "false", id, fId)).toBe("Nonaktif");
    expect(fieldLabel("pausedReason", en)).toBe("Pause reason");
    expect(valueText("pausedReason", "Turned off after 20 failed attempts in a row.", id, fId)).toBe(
      "Dimatikan setelah 20 percobaan gagal berturut-turut.",
    );
    expect(valueText("themeDefault", "dark", id, fId)).toBe(id.theme.dark);
    expect(valueText("pillars", '["Craft","Process"]', en, fEn)).toBe("Craft, Process");
    expect(valueText("apiKey", "[redacted]", en, fEn)).toBe("Hidden");
    expect(valueText("tagline", undefined, en, fEn)).toBeNull();
    expect(valueText("scheduledAt", "2026-12-02T10:00:00.000Z", en, fEn)).toContain("2026");
  });
});
