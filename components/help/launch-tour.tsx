"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTour } from "@/components/onboarding/tour/provider";
import { TOURS, type TourId } from "@/lib/onboarding/tours";
import { normalizePath } from "@/lib/onboarding/help";

/**
 * A tour runs on the page it explains, so starting one from elsewhere (the
 * Help hub) is two steps: go to the page, then start once its anchors exist.
 * The request survives the navigation here; `PendingTourRunner` (mounted in
 * the top bar, so on every dashboard page) picks it up.
 */
let pending: { id: TourId; at: number } | null = null;

/** A request older than this is dropped (the member went somewhere else). */
const PENDING_TTL_MS = 15_000;
/** How long to wait for the page's first anchor before starting anyway. */
const ANCHOR_WAIT_MS = 4_000;

/** Returns `launch(id)`: starts the tour here, or goes to its page and starts it there. */
export function useLaunchTour(): (id: TourId) => void {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const { startTour } = useTour();
  return React.useCallback(
    (id: TourId) => {
      const route = TOURS[id].route;
      if (normalizePath(pathname) === route) {
        startTour(id);
        return;
      }
      pending = { id, at: Date.now() };
      router.push(route);
    },
    [pathname, router, startTour],
  );
}

/** Starts a tour requested by `useLaunchTour` once its page has rendered. */
export function PendingTourRunner() {
  const pathname = usePathname() ?? "";
  const { startTour } = useTour();

  React.useEffect(() => {
    const request = pending;
    if (!request) return;
    if (Date.now() - request.at > PENDING_TTL_MS) {
      pending = null;
      return;
    }
    const tour = TOURS[request.id];
    if (normalizePath(pathname) !== tour.route) return;

    // Page anchors (not the sidebar ones) show the page has loaded its content.
    const anchor = tour.steps.find((s) => !s.anchor.startsWith("nav."))?.anchor;
    const deadline = Date.now() + ANCHOR_WAIT_MS;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const ready = !anchor || document.querySelector(`[data-tour="${anchor}"]`) !== null;
      if (ready || Date.now() > deadline) {
        // Cleared only here, so a re-run effect (Strict Mode) still finds it.
        pending = null;
        startTour(request.id);
      } else {
        timer = setTimeout(tick, 150);
      }
    };
    timer = setTimeout(tick, 120);
    return () => clearTimeout(timer);
  }, [pathname, startTour]);

  return null;
}
