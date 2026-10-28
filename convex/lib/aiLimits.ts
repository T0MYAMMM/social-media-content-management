// Input caps for the AI actions — keep one request from burning an unbounded
// number of tokens. Oversized prompts are rejected; oversized history is trimmed.

export const MAX_PROMPT_CHARS = 4000;
export const MAX_HISTORY_ITEMS = 20;
export const MAX_HISTORY_ITEM_CHARS = 4000;
export const MAX_HISTORY_TOTAL_CHARS = 16000;

export const CHAT_MAX_TOKENS = 800;
export const GENERATE_MAX_TOKENS = 1200;

export const MIN_IDEA_COUNT = 1;
export const MAX_IDEA_COUNT = 10;
export const DEFAULT_IDEA_COUNT = 5;

// Embedding batch caps (reindex / retrieve).
export const MAX_EMBED_TEXTS = 1000;
export const MAX_EMBED_TEXT_CHARS = 8000;

type HistoryMessage = { role: "user" | "assistant"; content: string };

/** Clamp an idea count to [MIN, MAX]; non-finite/undefined falls back to the default. */
export function clampIdeaCount(count: number | undefined): number {
  if (count === undefined || !Number.isFinite(count)) return DEFAULT_IDEA_COUNT;
  return Math.min(MAX_IDEA_COUNT, Math.max(MIN_IDEA_COUNT, Math.floor(count)));
}

/**
 * Keep the most recent history that fits the item/char budget. Each message is
 * truncated to MAX_HISTORY_ITEM_CHARS; the oldest are dropped first, and the
 * result never starts with an assistant turn (providers expect user first).
 */
export function trimHistory(history: HistoryMessage[] | undefined): HistoryMessage[] {
  const kept: HistoryMessage[] = [];
  let total = 0;
  for (const m of [...(history ?? [])].reverse().slice(0, MAX_HISTORY_ITEMS)) {
    const content = m.content.slice(0, MAX_HISTORY_ITEM_CHARS);
    if (total + content.length > MAX_HISTORY_TOTAL_CHARS) break;
    total += content.length;
    kept.unshift({ role: m.role, content });
  }
  while (kept.length && kept[0].role !== "user") kept.shift();
  return kept;
}
