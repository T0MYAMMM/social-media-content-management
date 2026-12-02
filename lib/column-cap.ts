// Pipeline column state kept on the client: how many matches a column search
// asks the server for, and which columns are collapsed (saved in localStorage).
// Browsing a column is cursor-paged (hooks/use-cursor-pages.ts) and has no cap.
// Tested in tests/column-cap.test.ts.

import { BOARD_COLUMNS, COLUMN_SEARCH_MAX, COLUMN_STEP, type BoardColumn } from "@/convex/lib/contentViews";

export { COLUMN_SEARCH_MAX, COLUMN_STEP };

/** The search size after one more "Load more". */
export function nextLimit(current: number, step: number = COLUMN_STEP): number {
  return Math.min(COLUMN_SEARCH_MAX, current + step);
}

/**
 * True when a column search can still load more: the server has more matches
 * and the limit is below the cap. At the cap the column asks for a narrower
 * search instead of showing a button that would do nothing.
 */
export function canLoadMoreMatches(limit: number, hasMore: boolean): boolean {
  return hasMore && limit < COLUMN_SEARCH_MAX;
}

/** localStorage key of the collapsed columns. */
export const COLLAPSED_KEY = "cadence.pipeline.collapsed";

/** The collapsed columns saved as a JSON array; anything unreadable means none. */
export function parseCollapsed(raw: string | null | undefined): BoardColumn[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return BOARD_COLUMNS.filter((c) => value.includes(c));
  } catch {
    return [];
  }
}

/** The collapsed columns after toggling `column`, in board order. */
export function toggleCollapsed(current: readonly BoardColumn[], column: BoardColumn): BoardColumn[] {
  const next = new Set(current);
  if (next.has(column)) next.delete(column);
  else next.add(column);
  return BOARD_COLUMNS.filter((c) => next.has(c));
}
