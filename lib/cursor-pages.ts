// Page bookkeeping for cursor-paged Convex queries (hooks/use-cursor-pages.ts).
// Pure, tested in tests/cursor-pages.test.ts.
//
// Each loaded page is its own live query. The newest page is open: it returns
// `numItems` rows after its cursor. When the next page is asked for, the open
// page is pinned to the cursor it ended at, so rows added inside it later stay
// on that page instead of pushing its last row out of sight.

/** One page's query bounds: where it starts, and where it ends once pinned. */
export type PageSpec = { cursor: string | null; endCursor?: string };

/** What a page query returns (Convex's PaginationResult shape). */
export type PageResult<T> = { page: T[]; isDone: boolean; continueCursor: string };

export type PagesStatus = "LoadingFirstPage" | "CanLoadMore" | "LoadingMore" | "Exhausted";

/** The first page, open from the top. */
export const firstPages = (): PageSpec[] => [{ cursor: null }];

/** The pages after one more "Load more": the last page pinned at `continueCursor`, a new open page after it. */
export function addPage(pages: readonly PageSpec[], continueCursor: string): PageSpec[] {
  const last = pages.at(-1);
  if (!last) return firstPages();
  return [...pages.slice(0, -1), { ...last, endCursor: continueCursor }, { cursor: continueCursor }];
}

/**
 * The rows of the loaded pages in order (stopping at the first page still
 * loading), without repeats, and the list's status.
 */
export function joinPages<T extends { _id: string }>(
  results: readonly (PageResult<T> | undefined)[],
): { items: T[]; status: PagesStatus; continueCursor: string | null } {
  const items: T[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    if (!result) {
      return { items, status: i === 0 ? "LoadingFirstPage" : "LoadingMore", continueCursor: null };
    }
    for (const row of result.page) {
      if (seen.has(row._id)) continue;
      seen.add(row._id);
      items.push(row);
    }
  }
  const last = results.at(-1);
  if (!last) return { items, status: "LoadingFirstPage", continueCursor: null };
  return last.isDone
    ? { items, status: "Exhausted", continueCursor: null }
    : { items, status: "CanLoadMore", continueCursor: last.continueCursor };
}
