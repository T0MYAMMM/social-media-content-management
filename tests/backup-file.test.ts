import { describe, expect, it } from "vitest";
import { backupFileName, parseBackup } from "../lib/backup-file";

describe("parseBackup", () => {
  it("accepts an export and counts its rows", () => {
    const text = JSON.stringify({
      snapshotVersion: 2,
      exportedAt: 1,
      tables: { contentIdeas: [{ title: "a" }, { title: "b" }], brandProfile: [{}] },
    });
    expect(parseBackup(text)?.rows).toBe(3);
  });

  it("rejects text that isn't JSON", () => {
    expect(parseBackup("not json")).toBeNull();
  });

  it("rejects JSON without a version or tables", () => {
    expect(parseBackup(JSON.stringify({ tables: { contentIdeas: [] } }))).toBeNull();
    expect(parseBackup(JSON.stringify({ snapshotVersion: 2 }))).toBeNull();
    expect(parseBackup(JSON.stringify({ snapshotVersion: 2, tables: {} }))).toBeNull();
    expect(parseBackup(JSON.stringify([1, 2]))).toBeNull();
  });

  it("rejects unknown tables and non-object rows", () => {
    expect(parseBackup(JSON.stringify({ snapshotVersion: 2, tables: { users: [] } }))).toBeNull();
    expect(parseBackup(JSON.stringify({ snapshotVersion: 2, tables: { contentIdeas: [1] } }))).toBeNull();
    expect(parseBackup(JSON.stringify({ snapshotVersion: 2, tables: { contentIdeas: {} } }))).toBeNull();
  });
});

describe("backupFileName", () => {
  it("uses the UTC date", () => {
    expect(backupFileName(Date.UTC(2026, 11, 2, 23, 0))).toBe("cadence-backup-2026-12-02.json");
  });
});
