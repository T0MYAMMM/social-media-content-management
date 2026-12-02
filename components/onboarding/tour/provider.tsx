"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  TOURS,
  isSidebarAnchor,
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
/** Give the page this long to render its targets before running with what is there. */
const READY_TIMEOUT = 6000;
const POLL_MS = 200;

type Request = { id: TourId; auto: boolean };
type Running = { id: TourId; steps: TourStep[]; index: number };

/**
 * Runs product tours (lib/onboarding/tours.ts). Mounted once in the dashboard
 * shell. A page's tour starts by itself once per user (until finished or
 * skipped), and any tour can be replayed with `startTour`.
 */
export function TourProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = normalizePath(usePathname() ?? "");
  const isMobile = useIsMobile();
  const me = useQuery(api.users.currentUser);
  const progress = useQuery(api.onboarding.progress);
  const completeTour = useMutation(api.onboarding.completeTour);
  const skipTour = useMutation(api.onboarding.skipTour);

  const [request, setRequest] = React.useState<Request | null>(null);
  const [running, setRunning] = React.useState<Running | null>(null);
  /** The page view that already had its one automatic tour attempt. */
  const autoTriedPath = React.useRef<string | null>(null);
  /** Where focus was before the tour, to hand it back afterwards. */
  const returnFocus = React.useRef<HTMLElement | null>(null);
  const mobileRef = React.useRef(isMobile);
  React.useEffect(() => {
    mobileRef.current = isMobile;
  }, [isMobile]);

  // Leaving the page ends its tour (nothing is recorded) and drops a pending auto start.
  const [seenPath, setSeenPath] = React.useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    if (running && TOURS[running.id].route !== pathname) setRunning(null);
    if (request?.auto) setRequest(null);
  }

  // Auto start: once per page view, after a short delay, for a tour not yet done or skipped.
  React.useEffect(() => {
    if (request || running || !me || !progress) return;
    if (autoTriedPath.current === pathname) return;
    const id = pickAutoStartTour({
      pathname,
      role: me.role,
      toursDone: progress.toursDone,
      toursSkipped: progress.toursSkipped,
    });
    if (!id) {
      autoTriedPath.current = pathname;
      return;
    }
    // Re-armed if progress changes meanwhile (e.g. the tour was just finished elsewhere).
    const timer = window.setTimeout(() => {
      autoTriedPath.current = pathname;
      setRequest({ id, auto: true });
    }, AUTO_START_DELAY);
    return () => window.clearTimeout(timer);
  }, [pathname, request, running, me, progress]);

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
    const timer = window.setInterval(() => {
      if (tourBlocked()) return;
      const ready = tour.steps.some((s) => !isSidebarAnchor(s.anchor) && findAnchor(s.anchor) !== null);
      if (!ready && Date.now() - since < READY_TIMEOUT) return;
      window.clearInterval(timer);
      const steps = runnableSteps(tour.steps, {
        isMobile: mobileRef.current,
        hasAnchor: (anchor) => findAnchor(anchor) !== null,
      });
      setRequest(null);
      // One tour per page view: a manual start also uses up the automatic one.
      autoTriedPath.current = tour.route;
      if (steps.length === 0) return;
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setRunning({ id: tour.id, steps, index: 0 });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [request, pathname, router]);

  const startTour = React.useCallback((id: TourId) => {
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
