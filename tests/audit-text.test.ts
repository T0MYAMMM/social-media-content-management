import { describe, expect, it } from "vitest";
import { en } from "../lib/i18n/en";
import { id } from "../lib/i18n/id";
import { createFormatter } from "../lib/i18n/format";
import { AUDIT_ACTION_NAMES } from "../convex/lib/audit";
import {
  actionLabel,
  actorLabel,
  auditGroup,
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

describe("summaryText", () => {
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
    expect(valueText("themeDefault", "dark", id, fId)).toBe(id.theme.dark);
    expect(valueText("pillars", '["Craft","Process"]', en, fEn)).toBe("Craft, Process");
    expect(valueText("apiKey", "[redacted]", en, fEn)).toBe("Hidden");
    expect(valueText("tagline", undefined, en, fEn)).toBeNull();
    expect(valueText("scheduledAt", "2026-12-02T10:00:00.000Z", en, fEn)).toContain("2026");
  });
});
