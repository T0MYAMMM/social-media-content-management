import type { OptimisticLocalStore } from "convex/browser";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { BoardColumn } from "@/convex/lib/contentViews";
import type { Stage } from "@/components/templates/personal-brand/shared/types";
import { columnOf } from "./shared";

/**
 * Optimistic stage change for the board: the card leaves every loaded column
 * and goes to the top of its new column (unless a search or another platform
 * hides it there), and the column counts follow. The server result replaces
 * this as soon as it arrives, in the right order; a refused move rolls back.
 */
export function moveCardOptimistically(
  store: OptimisticLocalStore,
  { id, stage }: { id: Id<"contentItems">; stage: Stage },
): void {
  const columns = store.getAllQueries(api.contentViews.column);
  const moved = columns.flatMap(({ value }) => value?.items ?? []).find((i) => i._id === id);
  if (!moved) return;
  const from = columnOf(moved.stage) as BoardColumn;
  const to = columnOf(stage) as BoardColumn;
  const updated = { ...moved, stage };

  for (const { args, value } of columns) {
    if (!value) continue;
    const rest = value.items.filter((i) => i._id !== id);
    const shows = args.column === to && !args.search && (!args.platform || args.platform === moved.platform);
    store.setQuery(api.contentViews.column, args, { ...value, items: shows ? [updated, ...rest] : rest });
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
