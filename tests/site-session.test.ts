import { describe, expect, it } from "vitest";
import { isSessionId } from "../convex/lib/siteAnalytics";
import { SESSION_KEY, randomSessionId, sessionIdFor, utcDayKey } from "../lib/site-session";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

const NOON = Date.parse("2026-12-02T12:00:00Z");
const NEXT_DAY = Date.parse("2026-12-03T00:00:01Z");

describe("site session id", () => {
  it("makes ids the server accepts", () => {
    for (let i = 0; i < 20; i++) expect(isSessionId(randomSessionId())).toBe(true);
  });

  it("keeps the same id within a UTC day", () => {
    const storage = memoryStorage();
    const first = sessionIdFor(storage, NOON);
    expect(sessionIdFor(storage, NOON + 3_600_000)).toBe(first);
    expect(JSON.parse(storage.data.get(SESSION_KEY)!)).toEqual({ day: "2026-12-02", id: first });
  });

  it("starts a new id on a new UTC day", () => {
    const storage = memoryStorage();
    const first = sessionIdFor(storage, NOON);
    const second = sessionIdFor(storage, NEXT_DAY);
    expect(second).not.toBe(first);
    expect(utcDayKey(NEXT_DAY)).toBe("2026-12-03");
  });

  it("replaces a corrupt or invalid stored value", () => {
    const corrupt = memoryStorage({ [SESSION_KEY]: "{not json" });
    expect(sessionIdFor(corrupt, NOON, () => "abcdefgh12")).toBe("abcdefgh12");
    const invalid = memoryStorage({ [SESSION_KEY]: JSON.stringify({ day: "2026-12-02", id: "bad id!" }) });
    expect(sessionIdFor(invalid, NOON, () => "abcdefgh34")).toBe("abcdefgh34");
  });

  it("still returns an id when storage is missing or throws", () => {
    expect(sessionIdFor(null, NOON, () => "abcdefgh56")).toBe("abcdefgh56");
    const throwing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(sessionIdFor(throwing, NOON, () => "abcdefgh78")).toBe("abcdefgh78");
  });
});
