"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { clampPage, patchParams, readPaging, type ParamPatch } from "@/lib/list-params";

/**
 * A list's page, page size and filters, kept in the URL query string. `set`
 * changes them (a filter change goes back to page 1); `keepInRange` moves to
 * the last page when the current one no longer exists. Needs a Suspense
 * boundary above it (useSearchParams).
 */
export function useListParams() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const params = React.useMemo(() => new URLSearchParams(search.toString()), [search]);
  const { page, pageSize } = readPaging(params);

  const set = React.useCallback(
    (patch: ParamPatch) => {
      const qs = patchParams(params, patch);
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  const get = React.useCallback((key: string) => params.get(key) ?? undefined, [params]);

  return { page, pageSize, get, set };
}

/** Moves to the last page when a result says the current page is past the end. */
export function useKeepPageInRange(
  page: number,
  result: { totalPages: number; total: number } | undefined,
  set: (patch: ParamPatch) => void,
) {
  React.useEffect(() => {
    if (!result) return;
    const target = clampPage(page, result.totalPages, result.total);
    if (target !== null) set({ page: target });
  }, [page, result, set]);
}

/** Keeps the last result on screen while the next page loads. */
export function useLastResult<T>(result: T | undefined): T | undefined {
  const [shown, setShown] = React.useState(result);
  if (result !== undefined && result !== shown) setShown(result);
  return result ?? shown;
}
