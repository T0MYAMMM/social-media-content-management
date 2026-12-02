"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { MediaAsset } from "./types";
import { withId } from "./store";

/**
 * The media assets with these ids, as a map by id (undefined while loading).
 * The Gallery is paged, so views that only show a few thumbnails look them up
 * instead of loading every asset.
 */
export function useMediaByIds(ids: readonly string[]): Map<string, MediaAsset> | undefined {
  // A stable argument, so the subscription only changes when the set of ids does.
  const key = [...new Set(ids)].sort().join(",");
  const args = React.useMemo(() => (key ? { ids: key.split(",") } : "skip"), [key]);
  const rows = useQuery(api.media.byIds, args);
  return React.useMemo(() => {
    if (!key) return new Map();
    if (rows === undefined) return undefined;
    return new Map(withId<MediaAsset>(rows).map((m) => [m.id, m]));
  }, [key, rows]);
}
