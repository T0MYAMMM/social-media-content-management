import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import { stripSecrets } from "../convex/lib/accountTokens";
import {
  BACKUP_NOT_CADENCE_MESSAGE,
  BACKUP_TABLES,
  MAX_BACKUP_ROWS,
  backupBadRowMessage,
  backupTooLargeMessage,
  matchesValidator,
  remapReferences,
  validateBackup,
  type BackupTable,
  type ValidatorLike,
} from "../convex/lib/backupValidate";
import { BACKUP_TABLES as CLIENT_BACKUP_TABLES } from "../lib/backup-file";
import { translateServerMessage } from "../lib/i18n/server-messages";
import { id as idDict } from "../lib/i18n/id";

const VALIDATORS = Object.fromEntries(
  BACKUP_TABLES.map((t) => [t, schema.tables[t].validator as unknown as ValidatorLike]),
) as Record<BackupTable, ValidatorLike>;
const clean = (t: BackupTable, row: Record<string, unknown>) => (t === "socialAccounts" ? stripSecrets(row) : row);

const idea = { _id: "idea1", _creationTime: 1, title: "T", hook: "H", notes: "", status: "spark", source: "manual", tags: [], score: 50, createdAt: 1 };
const media = { _id: "m1", source: "url", url: "https://x/a.jpg", thumbUrl: "https://x/a.jpg", width: 1, height: 1, alt: "", tags: [], createdAt: 1 };
const account = { _id: "acc1", platform: "instagram", handle: "h", displayName: "H", avatarUrl: "", followers: 0, following: 0, connected: true, accessToken: "secret" };
const item = { _id: "c1", title: "Post", platform: "instagram", format: "post", caption: "", mediaAssetIds: ["m1", "gone"], ideaId: "idea1", stage: "production", createdAt: 1 };
const inbox = { platform: "instagram", accountId: "acc1", type: "comment", author: "a", text: "hi", status: "unread", ts: 1 };

const snap = (tables: Record<string, unknown>) => ({ snapshotVersion: 2, exportedAt: 1, tables });

describe("validateBackup", () => {
  it("accepts a real-looking export, drops system fields and tokens", () => {
    const res = validateBackup(snap({ contentIdeas: [idea], mediaAssets: [media], socialAccounts: [account], contentItems: [item], interactions: [inbox], brandProfile: [{}] }), VALIDATORS, clean);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.rows).toBe(6);
    const { _id, _creationTime, ...ideaDoc } = idea;
    void _id;
    void _creationTime;
    expect(res.tables.contentIdeas[0]).toEqual({ oldId: "idea1", doc: ideaDoc });
    expect(res.tables.socialAccounts[0].doc).not.toHaveProperty("accessToken");
    expect(res.tables.interactions[0].oldId).toBeNull();
  });

  it("rejects files that are not Cadence backups", () => {
    for (const bad of [null, [], "x", { tables: {} }, { snapshotVersion: 9, tables: { contentIdeas: [] } }, snap({}), snap({ users: [] }), snap({ contentIdeas: {} })]) {
      expect(validateBackup(bad, VALIDATORS)).toEqual({ ok: false, message: BACKUP_NOT_CADENCE_MESSAGE });
    }
  });

  it("rejects a backup over the row cap before looking at rows", () => {
    const rows = Array.from({ length: MAX_BACKUP_ROWS + 1 }, () => 1);
    expect(validateBackup(snap({ contentIdeas: rows }), VALIDATORS)).toEqual({ ok: false, message: backupTooLargeMessage(MAX_BACKUP_ROWS) });
  });

  it("names the table and row of a row that does not match the schema", () => {
    const cases: [string, unknown][] = [
      ["missing field", { ...idea, title: undefined }],
      ["wrong type", { ...idea, score: "high" }],
      ["bad literal", { ...idea, status: "deleted" }],
      ["unknown field", { ...idea, extra: 1 }],
      ["not an object", 5],
      ["oversized", { ...idea, notes: "x".repeat(100_001) }],
    ];
    for (const [label, row] of cases) {
      expect(validateBackup(snap({ contentIdeas: [idea, row] }), VALIDATORS), label).toEqual({
        ok: false,
        message: backupBadRowMessage("contentIdeas", 2),
      });
    }
  });

  it("covers the same tables as the client-side file check", () => {
    expect([...BACKUP_TABLES].sort()).toEqual([...CLIENT_BACKUP_TABLES].sort());
  });

  it("has translations for its messages", () => {
    expect(translateServerMessage(BACKUP_NOT_CADENCE_MESSAGE, idDict)).toBe(idDict.server.backupNotCadence);
    expect(translateServerMessage(backupBadRowMessage("contentItems", 3), idDict)).toContain("contentItems");
    expect(translateServerMessage(backupTooLargeMessage(4000), idDict)).toContain("4000");
  });
});

describe("matchesValidator", () => {
  it("checks optional fields, unions, arrays and records", () => {
    const v: ValidatorLike = {
      kind: "object",
      fields: {
        a: { kind: "string", isOptional: "required" },
        b: { kind: "float64", isOptional: "optional" },
        c: { kind: "array", isOptional: "optional", element: { kind: "union", members: [{ kind: "literal", value: "x" }, { kind: "null" }] } },
        d: { kind: "record", isOptional: "optional", value: { kind: "boolean" } },
      },
    };
    expect(matchesValidator(v, { a: "s" })).toBe(true);
    expect(matchesValidator(v, { a: "s", b: 1, c: ["x", null], d: { k: true } })).toBe(true);
    expect(matchesValidator(v, { a: "s", c: ["y"] })).toBe(false);
    expect(matchesValidator(v, { a: "s", d: { k: 1 } })).toBe(false);
    expect(matchesValidator(v, { b: 1 })).toBe(false);
  });
});

describe("remapReferences", () => {
  const ids = {
    media: new Map([["m1", "new-m1"]]),
    ideas: new Map([["idea1", "new-idea1"]]),
    accounts: new Map([["acc1", "new-acc1"]]),
  };

  it("points content items at restored media and ideas, dropping missing ones", () => {
    const out = remapReferences("contentItems", item, ids);
    expect(out.mediaAssetIds).toEqual(["new-m1"]);
    expect(out.ideaId).toBe("new-idea1");
    expect(remapReferences("contentItems", { ...item, ideaId: "nope" }, ids)).not.toHaveProperty("ideaId");
  });

  it("points inbox items at restored accounts", () => {
    expect(remapReferences("interactions", inbox, ids).accountId).toBe("new-acc1");
    expect(remapReferences("interactions", { ...inbox, accountId: "x" }, ids)).not.toHaveProperty("accountId");
    expect(remapReferences("contentIdeas", idea, ids)).toBe(idea);
  });
});
