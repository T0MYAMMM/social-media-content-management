import type { OptimisticLocalStore } from "convex/browser";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import type { BoardColumn } from "@/convex/lib/contentViews";
import type { Stage } from "@/components/templates/personal-brand/shared/types";
import { columnOf } from "./shared";

type Item = Doc<"contentItems">;

/**
 * Optimistic stage change for the board: the card leaves every loaded column
 * page and search, and goes to the top of its new column's first page (unless
 * another platform hides it there), and the column counts follow. The server
 * result replaces this as soon as it arrives, in the right order; a refused
 * move rolls back.
 */
export function moveCardOptimistically(
  store: OptimisticLocalStore,
  { id, stage }: { id: Id<"contentItems">; stage: Stage },
): void {
  const pages = store.getAllQueries(api.contentViews.column);
  const searches = store.getAllQueries(api.contentViews.columnSearch);
  const moved: Item | undefined = [
    ...pages.flatMap(({ value }) => value?.page ?? []),
    ...searches.flatMap(({ value }) => value?.items ?? []),
  ].find((i) => i._id === id);
  if (!moved) return;
  const from = columnOf(moved.stage) as BoardColumn;
  const to = columnOf(stage) as BoardColumn;
  const updated = { ...moved, stage };

  for (const { args, value } of pages) {
    if (!value) continue;
    const rest = value.page.filter((i) => i._id !== id);
    const shows =
      args.column === to && args.paginationOpts.cursor === null && (!args.platform || args.platform === moved.platform);
    store.setQuery(api.contentViews.column, args, { ...value, page: shows ? [updated, ...rest] : rest });
  }
  // A search shows the card again once the server says it still matches there.
  for (const { args, value } of searches) {
    if (!value) continue;
    store.setQuery(api.contentViews.columnSearch, args, { ...value, items: value.items.filter((i) => i._id !== id) });
  }

  if (from === to) return;
  for (const { args, value } of store.getAllQueries(api.contentViews.columnCounts)) {
    if (!value || args.search || (args.platform && args.platform !== moved.platform)) continue;
    const bump = (c: { count: number; capped: boolean }, by: number) =>
      c.capped ? c : { ...c, count: Math.max(0, c.count + by) };
    store.setQuery(api.contentViews.columnCounts, args, {
      ...value,
      [from]: bump(value[from], -1),
      [to]: bump(value[to], 1),
    });
  }
}
