"use client";

import * as React from "react";
import { findAnchor } from "./dom";

export type TargetRect = { top: number; left: number; width: number; height: number };

function sameRect(a: TargetRect | null, b: TargetRect | null): boolean {
  if (a === null || b === null) return a === b;
  return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;
}

/**
 * The live viewport rect of the element marked `data-tour="<anchor>"`. Read
 * every animation frame while mounted, so the spotlight follows scrolling,
 * resizing, layout shifts and re-rendered targets. `elRef` always holds the
 * current element (for the popover's virtual anchor).
 */
export function useTargetRect(anchor: string) {
  const elRef = React.useRef<HTMLElement | null>(null);
  const [rect, setRect] = React.useState<TargetRect | null>(null);

  React.useEffect(() => {
    let frame = 0;
    let last: TargetRect | null = null;
    elRef.current = null;
    const tick = () => {
      if (!elRef.current?.isConnected) elRef.current = findAnchor(anchor);
      const r = elRef.current?.getBoundingClientRect();
      const next = r ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
      if (!sameRect(last, next)) {
        last = next;
        setRect(next);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [anchor]);

  return { rect, elRef };
}
