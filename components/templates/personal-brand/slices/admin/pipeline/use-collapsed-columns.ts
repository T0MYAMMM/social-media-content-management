"use client";

import * as React from "react";
import type { BoardColumn } from "@/convex/lib/contentViews";
import { COLLAPSED_KEY, parseCollapsed, toggleCollapsed } from "@/lib/column-cap";

// Collapsed Pipeline columns, saved in localStorage. Storage can be blocked
// (private windows, strict settings), so every access is guarded and an
// in-memory copy keeps the toggle working for the session.

const listeners = new Set<() => void>();
let memory: string | null = null;

function read(): string | null {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) ?? memory;
  } catch {
    return memory;
  }
}

function write(value: string): void {
  memory = value;
  try {
    window.localStorage.setItem(COLLAPSED_KEY, value);
  } catch {
    // Blocked storage: the in-memory copy still works until reload.
  }
  for (const notify of listeners) notify();
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  window.addEventListener("storage", notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", notify);
  };
}

/** The collapsed columns (none on the server render) and a toggle. */
export function useCollapsedColumns(): [BoardColumn[], (column: BoardColumn) => void] {
  const raw = React.useSyncExternalStore(subscribe, read, () => null);
  const collapsed = React.useMemo(() => parseCollapsed(raw), [raw]);
  const toggle = React.useCallback(
    (column: BoardColumn) => write(JSON.stringify(toggleCollapsed(collapsed, column))),
    [collapsed],
  );
  return [collapsed, toggle];
}
