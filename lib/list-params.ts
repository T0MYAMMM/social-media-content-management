// List state in the URL query string (page, page size, filters), so a reload or
// the Back button keeps the page. Pure, tested in tests/list-params.test.ts;
// hooks/use-list-params.ts wires it to the Next router.

import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from "@/convex/lib/paging";

export { DEFAULT_PAGE_SIZE, PAGE_SIZES };

export type ParamValue = string | number | undefined | null;
export type ParamPatch = Record<string, ParamValue>;

/** Values that mean "no filter" and are left out of the URL. */
const EMPTY = new Set(["", "all"]);

/** The page and page size from the query string; anything invalid falls back. */
export function readPaging(
  params: URLSearchParams,
  { sizes = PAGE_SIZES, defaultSize = DEFAULT_PAGE_SIZE }: { sizes?: readonly number[]; defaultSize?: number } = {},
): { page: number; pageSize: number } {
  const page = Number(params.get("page"));
  const size = Number(params.get("size"));
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: sizes.includes(size) ? size : defaultSize,
  };
}

/**
 * The query string after applying `patch`. Changing any key other than `page`
 * (a filter, the search, the page size) sends the list back to page 1. Defaults
 * and empty filters are dropped so the URL stays short.
 */
export function patchParams(
  current: URLSearchParams,
  patch: ParamPatch,
  { defaultSize = DEFAULT_PAGE_SIZE }: { defaultSize?: number } = {},
): string {
  const next = new URLSearchParams(current.toString());
  let resetPage = false;
  for (const [key, raw] of Object.entries(patch)) {
    const value = raw === undefined || raw === null ? "" : String(raw);
    const dropped =
      EMPTY.has(value) || (key === "page" && value === "1") || (key === "size" && value === String(defaultSize));
    if (key !== "page" && (current.get(key) ?? "") !== (dropped ? "" : value)) resetPage = true;
    if (dropped) next.delete(key);
    else next.set(key, value);
  }
  if (resetPage && !("page" in patch)) next.delete("page");
  return next.toString();
}

/** The page to move to when the current one is past the end (null when it is fine). */
export function clampPage(page: number, totalPages: number, total: number): number | null {
  if (total > 0 && page > totalPages) return totalPages;
  return null;
}
