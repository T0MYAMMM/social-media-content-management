"use client";

import * as React from "react";

// While the setup wizard or the welcome dialog is on screen, the body carries
// data-onboarding-overlay="open" so product tours do not auto-start on top of
// them (the tour engine reads the attribute). A count keeps the flag while more
// than one overlay is open.
let openCount = 0;

function sync() {
  if (typeof document === "undefined") return;
  if (openCount > 0) document.body.dataset.onboardingOverlay = "open";
  else delete document.body.dataset.onboardingOverlay;
}

/** Mark the body while `active` is true; cleared on close and on unmount. */
export function useOnboardingOverlay(active: boolean) {
  // Layout effect: set before paint, so a tour that checks right after load sees it.
  React.useLayoutEffect(() => {
    if (!active) return;
    openCount += 1;
    sync();
    return () => {
      openCount = Math.max(0, openCount - 1);
      sync();
    };
  }, [active]);
}
