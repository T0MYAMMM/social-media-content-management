// A board column that shows its first few cards until it is expanded.
// Tested in tests/column-cap.test.ts.

/** Cards a Pipeline column shows before "Show all". */
export const COLUMN_LIMIT = 20;

/** The cards to show and how many stay hidden behind "Show all". */
export function capColumn<T>(
  items: readonly T[],
  expanded: boolean,
  limit: number = COLUMN_LIMIT,
): { shown: readonly T[]; hidden: number } {
  if (expanded || items.length <= limit) return { shown: items, hidden: 0 };
  return { shown: items.slice(0, limit), hidden: items.length - limit };
}
