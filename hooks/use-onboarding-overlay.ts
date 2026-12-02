"use client";

import * as React from "react";

// While the setup wizard or the welcome dialog is on screen, the body carries
// data-onboarding-overlay="open" so product tours do not auto-start on top of
// them (the tour engine reads the attribute and subscribes through
// useOnboardingOverlayOpen). A count keeps the flag while more than one
// overlay is open.
let openCount = 0;
const listeners = new Set<() => void>();

function sync() {
  if (typeof document !== "undefined") {
    if (openCount > 0) document.body.dataset.onboardingOverlay = "open";
    else delete document.body.dataset.onboardingOverlay;
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const isOpen = () => openCount > 0;
const isOpenOnServer = () => false;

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

/** True while the welcome dialog or setup wizard is on screen. */
export function useOnboardingOverlayOpen(): boolean {
  return React.useSyncExternalStore(subscribe, isOpen, isOpenOnServer);
}
