// The public site's analytics session id: random, kept in sessionStorage, so
// it lasts for one tab and one UTC day and is never shared between tabs.
// No cookies, nothing that identifies a person (see convex/lib/siteAnalytics.ts).

export const SESSION_KEY = "cadence-site-session";

type Stored = { day: string; id: string };

/** "2026-12-02" for the UTC day of `now`. */
export function utcDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** 32 hex characters; matches the server's session id pattern. */
export function randomSessionId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function read(storage: Pick<Storage, "getItem">): Stored | null {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(SESSION_KEY) ?? "null");
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as Stored).day === "string" &&
      typeof (parsed as Stored).id === "string" &&
      /^[A-Za-z0-9_-]{8,64}$/.test((parsed as Stored).id)
    ) {
      return parsed as Stored;
    }
  } catch {
    // Unreadable value: start a new session.
  }
  return null;
}

/**
 * This tab's session id for today: the stored one when it is from today,
 * otherwise a new one (saved when storage allows; a blocked storage still
 * gets an id for this page).
 */
export function sessionIdFor(
  storage: Pick<Storage, "getItem" | "setItem"> | null,
  now: number,
  newId: () => string = randomSessionId,
): string {
  const day = utcDayKey(now);
  const stored = storage ? read(storage) : null;
  if (stored && stored.day === day) return stored.id;
  const id = newId();
  try {
    storage?.setItem(SESSION_KEY, JSON.stringify({ day, id } satisfies Stored));
  } catch {
    // Storage full or blocked: the id still works for this page.
  }
  return id;
}
