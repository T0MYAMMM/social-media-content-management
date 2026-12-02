/**
 * Copilot chat history helpers: grouping chats by day for the history rail,
 * filtering them by title, and naming a new chat after its first prompt.
 * Pure functions, so the rail stays a thin view and these stay testable.
 */

export type HistoryGroupId = "today" | "yesterday" | "earlier";

export type HistoryGroup<T> = { id: HistoryGroupId; items: T[] };

/** Longest title a chat gets from its first prompt. */
export const SESSION_TITLE_MAX = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local midnight of the day that contains `ms`. */
function localDayStart(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Split chats (newest first) into Today, Yesterday and Earlier, by the
 * viewer's local day. Order inside each group is kept; empty groups are left out.
 */
export function groupSessionsByDay<T extends { startedAt: number }>(
  sessions: readonly T[],
  now: number,
): HistoryGroup<T>[] {
  const today = localDayStart(now);
  // One day back from today's midnight; a 23 h or 25 h DST day still lands in yesterday.
  const yesterday = localDayStart(today - DAY_MS / 2);
  const groups: Record<HistoryGroupId, T[]> = { today: [], yesterday: [], earlier: [] };
  for (const s of sessions) {
    if (s.startedAt >= today) groups.today.push(s);
    else if (s.startedAt >= yesterday) groups.yesterday.push(s);
    else groups.earlier.push(s);
  }
  return (["today", "yesterday", "earlier"] as const)
    .filter((id) => groups[id].length > 0)
    .map((id) => ({ id, items: groups[id] }));
}

/** Chats whose title contains the query (case-insensitive). Blank query keeps all. */
export function filterSessions<T extends { title: string }>(sessions: readonly T[], query: string): T[] {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return [...sessions];
  return sessions.filter((s) => s.title.toLocaleLowerCase().includes(q));
}

/** A chat title from its first prompt: one line, cut at a word near the limit. */
export function titleFromPrompt(prompt: string, fallback: string): string {
  const line = prompt.replace(/\s+/g, " ").trim();
  if (!line) return fallback;
  if (line.length <= SESSION_TITLE_MAX) return line;
  const cut = line.slice(0, SESSION_TITLE_MAX);
  const space = cut.lastIndexOf(" ");
  return `${(space > SESSION_TITLE_MAX / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * Starter prompts for an empty chat: one per content pillar (up to `max`),
 * each from the next template in turn, or the generic starters when the
 * brand has no pillars. `index` is the pillar's place in the brand's list.
 */
export function starterPrompts(
  pillars: readonly string[] | undefined,
  pillarTemplates: readonly string[],
  generic: readonly string[],
  max = 4,
): { text: string; pillarIndex?: number }[] {
  const named = (pillars ?? [])
    .map((name, index) => ({ name: name.trim(), index }))
    .filter((p) => p.name.length > 0)
    .slice(0, max);
  if (named.length === 0 || pillarTemplates.length === 0) {
    return generic.slice(0, max).map((text) => ({ text }));
  }
  return named.map((p, i) => ({
    text: pillarTemplates[i % pillarTemplates.length].replace("{pillar}", p.name),
    pillarIndex: p.index,
  }));
}
