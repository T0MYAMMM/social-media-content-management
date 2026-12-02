"use client";

import * as React from "react";
import { useQueries } from "convex/react";
import { getFunctionName, type FunctionArgs, type FunctionReference, type FunctionReturnType } from "convex/server";
import { addPage, firstPages, joinPages, type PageResult, type PageSpec } from "@/lib/cursor-pages";

type PagedQuery = FunctionReference<
  "query",
  "public",
  { paginationOpts: { numItems: number; cursor: string | null; endCursor?: string | null } },
  PageResult<{ _id: string }>
>;
type Row<Q extends PagedQuery> = FunctionReturnType<Q>["page"][number];

type State = { key: string; pages: PageSpec[]; kept: Record<string, unknown> };

/**
 * A live, cursor-paged list (like Convex's usePaginatedQuery, for queries that
 * page with their own cursors). Every loaded page stays subscribed; asking for
 * more pins the last page to where it ended (lib/cursor-pages.ts), so no row
 * is skipped when rows are added above it. Pages keep their last result while
 * they re-subscribe, so the list never blinks.
 */
export function useCursorPages<Q extends PagedQuery>(
  query: Q,
  args: Omit<FunctionArgs<Q>, "paginationOpts"> | "skip",
  pageSize: number,
): { results: Row<Q>[]; status: ReturnType<typeof joinPages>["status"]; loadMore: () => void } {
  const key = args === "skip" ? "skip" : JSON.stringify(args);
  const [state, setState] = React.useState<State>(() => ({ key, pages: firstPages(), kept: {} }));
  let current = state;
  if (state.key !== key) {
    current = { key, pages: firstPages(), kept: {} };
    setState(current);
  }

  const name = getFunctionName(query);
  const requests = React.useMemo(() => {
    if (args === "skip") return {};
    return Object.fromEntries(
      current.pages.map((p, i) => [
        String(i),
        {
          query,
          args: {
            ...args,
            paginationOpts: { numItems: pageSize, cursor: p.cursor, ...(p.endCursor ? { endCursor: p.endCursor } : {}) },
          },
        },
      ]),
    );
    // `name` and `key` stand for `query` and `args` (new objects on every render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, key, current.pages, pageSize]);
  const live = useQueries(requests);

  // Remember each page's latest result (see above); an error is thrown like useQuery does.
  let kept = current.kept;
  for (const [k, r] of Object.entries(live)) {
    if (r instanceof Error) throw r;
    if (r !== undefined && kept[k] !== r) kept = { ...kept, [k]: r };
  }
  if (kept !== current.kept) setState({ ...current, kept });

  const results = current.pages.map((_, i) => (live[String(i)] ?? kept[String(i)]) as PageResult<Row<Q>> | undefined);
  const joined = joinPages<Row<Q>>(args === "skip" ? [] : results);
  const { continueCursor } = joined;
  const loadMore = React.useCallback(() => {
    if (continueCursor === null) return;
    // A second click before the new page renders would add the same page twice.
    setState((s) =>
      s.key === key && s.pages.at(-1)?.cursor !== continueCursor ? { ...s, pages: addPage(s.pages, continueCursor) } : s,
    );
  }, [continueCursor, key]);

  return { results: joined.items, status: joined.status, loadMore };
}
