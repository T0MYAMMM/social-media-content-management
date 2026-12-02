"use client";

import * as React from "react";
import { findAnchor } from "./dom";

export type TargetRect = { top: number; left: number; width: number; height: number };

function sameRect(a: TargetRect | null, b: TargetRect | null): boolean {
  if (a === null || b === null) return a === b;
  return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;
}

/**
 * The live viewport rect of the element marked `data-tour="<anchor>"`, so the
 * spotlight follows it. Measured only when something can move it: scrolling
 * (any scroll container), a window resize, the target resizing, or the DOM
 * changing (which also finds a target that renders late or is replaced).
 * Work is batched to one measurement per frame. With `enabled` false (mobile,
 * where the sheet needs no rect) nothing is observed. `elRef` always holds the
 * current element (for the popover's virtual anchor).
 */
export function useTargetRect(anchor: string, { enabled = true }: { enabled?: boolean } = {}) {
  const elRef = React.useRef<HTMLElement | null>(null);
  const [rect, setRect] = React.useState<TargetRect | null>(null);

  React.useEffect(() => {
    elRef.current = null;
    if (!enabled) return;

    let frame = 0;
    // undefined until the first measurement, which always lands (clears a previous step's rect).
    let last: TargetRect | null | undefined;
    const resizeObserver = new ResizeObserver(() => schedule());

    const update = () => {
      frame = 0;
      // Look the target up again when it is missing or was re-rendered away.
      if (!elRef.current?.isConnected) {
        resizeObserver.disconnect();
        elRef.current = findAnchor(anchor);
        if (elRef.current) resizeObserver.observe(elRef.current);
      }
      const r = elRef.current?.getBoundingClientRect();
      const next = r ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
      if (last === undefined || !sameRect(last, next)) {
        last = next;
        setRect(next);
      }
    };
    function schedule() {
      if (frame === 0) frame = requestAnimationFrame(update);
    }

    // Structural changes only (not attributes), so the spotlight's own style
    // updates never feed back into this.
    const mutationObserver = new MutationObserver(schedule);
    mutationObserver.observe(document.body, { childList: true, subtree: true });
    const listenerOptions: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener("scroll", schedule, listenerOptions);
    window.addEventListener("resize", schedule, { passive: true });
    schedule();

    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      mutationObserver.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("scroll", schedule, listenerOptions);
      window.removeEventListener("resize", schedule);
    };
  }, [anchor, enabled]);

  return { rect: enabled ? rect : null, elRef };
}
