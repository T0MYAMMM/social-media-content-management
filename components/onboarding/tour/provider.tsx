"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useIsMobile } from "@/hooks/use-mobile";
import { useOnboardingOverlayOpen } from "@/hooks/use-onboarding-overlay";
import {
  TOURS,
  hasPageAnchor,
  normalizePath,
  pickAutoStartTour,
  runnableSteps,
  type TourId,
  type TourStep,
} from "@/lib/onboarding/tours";
import { findAnchor, tourBlocked } from "./dom";
import { TourStepView } from "./tour-step";

type TourContextValue = {
  /** Start (or replay) a tour. From another page it navigates to the tour's page first. */
  startTour: (id: TourId) => void;
  /** The tour that is running or about to start. */
  activeTourId: TourId | null;
  /** True while a step is on screen. */
  isOpen: boolean;
};

const TourContext = React.createContext<TourContextValue>({
  startTour: () => {},
  activeTourId: null,
  isOpen: false,
});

/** Wait after the page loads before an automatic tour starts. */
const AUTO_START_DELAY = 900;
/** Give the page this long to render its targets; without any, the tour does not start. */
const READY_TIMEOUT = 6000;
const POLL_MS = 200;

type Request = { id: TourId; auto: boolean };
type Running = { id: TourId; steps: TourStep[]; index: number };

/**
 * Runs product tours (lib/onboarding/tours.ts). Mounted once in the dashboard
 * shell. A page's tour starts by itself once per user (until finished or
 * skipped) and at most once per session, and any tour can be replayed with
 * `startTour`. Leaving the page mid-tour counts as skipping it.
 */
export function TourProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = normalizePath(usePathname() ?? "");
  const isMobile = useIsMobile();
  const me = useQuery(api.users.currentUser);
  const progress = useQuery(api.onboarding.progress);
  const completeTour = useMutation(api.onboarding.completeTour);
  const skipTour = useMutation(api.onboarding.skipTour);
  const overlayOpen = useOnboardingOverlayOpen();

  const [request, setRequest] = React.useState<Request | null>(null);
  const [running, setRunning] = React.useState<Running | null>(null);
  /** A tour the member walked away from (left its page), to record as skipped. */
  const [left, setLeft] = React.useState<{ id: TourId } | null>(null);
  /** The page view that already had its one automatic tour attempt. */
  const autoTriedPath = React.useRef<string | null>(null);
  /** Tours that already started (or tried to) in this session: none auto-starts twice. */
  const attempted = React.useRef(new Set<TourId>());
  /** Where focus was before the tour, to hand it back afterwards. */
  const returnFocus = React.useRef<HTMLElement | null>(null);
  const mobileRef = React.useRef(isMobile);
  React.useEffect(() => {
    mobileRef.current = isMobile;
  }, [isMobile]);

  // Leaving the page ends its tour, recorded as skipped (it can be replayed
  // from Help), and drops a pending auto start.
  const [seenPath, setSeenPath] = React.useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    if (running && TOURS[running.id].route !== pathname) {
      setRunning(null);
      setLeft({ id: running.id });
    }
    if (request?.auto) setRequest(null);
  }
  React.useEffect(() => {
    if (left) skipTour({ tourId: left.id }).catch(() => {});
  }, [left, skipTour]);

  // The welcome dialog or setup wizard owns this page view: a pending automatic
  // tour is dropped, so closing it ("Later") starts nothing. "Take the tour"
  // starts the tour itself through startTour.
  if (overlayOpen && request?.auto) setRequest(null);
  React.useEffect(() => {
    if (overlayOpen) autoTriedPath.current = pathname;
  }, [overlayOpen, pathname]);

  // Auto start: once per page view and per session, after a short delay, for a
  // tour not yet done or skipped.
  React.useEffect(() => {
    if (overlayOpen || request || running || !me || !progress) return;
    if (autoTriedPath.current === pathname) return;
    const id = pickAutoStartTour({
      pathname,
      role: me.role,
      toursDone: progress.toursDone,
      toursSkipped: progress.toursSkipped,
    });
    if (!id || attempted.current.has(id)) {
      autoTriedPath.current = pathname;
      return;
    }
    // Re-armed if progress changes meanwhile (e.g. the tour was just finished elsewhere).
    const timer = window.setTimeout(() => {
      autoTriedPath.current = pathname;
      attempted.current.add(id);
      setRequest({ id, auto: true });
    }, AUTO_START_DELAY);
    return () => window.clearTimeout(timer);
  }, [pathname, request, running, me, progress, overlayOpen]);

  // A requested tour starts once its page is showing, nothing else is on top
  // of it, and its targets have rendered.
  React.useEffect(() => {
    if (!request) return;
    const tour = TOURS[request.id];
    if (pathname !== tour.route) {
      if (!request.auto) router.push(tour.route);
      return;
    }
    const since = Date.now();
    const hasAnchor = (anchor: string) => findAnchor(anchor) !== null;
    const timer = window.setInterval(() => {
      if (tourBlocked()) return;
      const ready = hasPageAnchor(tour.steps, hasAnchor);
      if (!ready && Date.now() - since < READY_TIMEOUT) return;
      window.clearInterval(timer);
      setRequest(null);
      // One tour per page view: a manual start also uses up the automatic one.
      autoTriedPath.current = tour.route;
      // Nothing on the page to point at (it never loaded): stop without recording
      // anything rather than run a sidebar-only tour and mark it done.
      if (!ready) return;
      const steps = runnableSteps(tour.steps, { isMobile: mobileRef.current, hasAnchor });
      if (steps.length === 0) return;
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setRunning({ id: tour.id, steps, index: 0 });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [request, pathname, router]);

  const startTour = React.useCallback((id: TourId) => {
    attempted.current.add(id);
    setRunning(null);
    setRequest({ id, auto: false });
  }, []);

  const end = React.useCallback(
    (outcome: "complete" | "skip") => {
      if (!running) return;
      const tourId = running.id;
      setRunning(null);
      // Recording can fail offline; the tour then simply offers itself again later.
      const record = outcome === "complete" ? completeTour({ tourId }) : skipTour({ tourId });
      record.catch(() => {});
      const back = returnFocus.current;
      returnFocus.current = null;
      if (back?.isConnected) requestAnimationFrame(() => back.focus({ preventScroll: true }));
    },
    [running, completeTour, skipTour],
  );

  /** Move by `delta`, passing over steps whose target has since left the page. */
  const go = React.useCallback(
    (delta: 1 | -1) => {
      if (!running) return;
      let next = running.index + delta;
      while (next >= 0 && next < running.steps.length && !findAnchor(running.steps[next].anchor)) next += delta;
      if (next >= running.steps.length) end("complete");
      else if (next >= 0) setRunning({ ...running, index: next });
    },
    [running, end],
  );

  const activeTourId = running?.id ?? request?.id ?? null;
  const value = React.useMemo(
    () => ({ startTour, activeTourId, isOpen: running !== null }),
    [startTour, activeTourId, running],
  );
  const step = running?.steps[running.index];

  return (
    <TourContext.Provider value={value}>
      {children}
      {running && step && (
        <TourStepView
          key={running.id}
          tourId={running.id}
          step={step}
          index={running.index}
          total={running.steps.length}
          mobile={isMobile}
          onNext={() => go(1)}
          onBack={() => go(-1)}
          onSkip={() => end("skip")}
        />
      )}
    </TourContext.Provider>
  );
}

export function useTour(): TourContextValue {
  return React.useContext(TourContext);
}
