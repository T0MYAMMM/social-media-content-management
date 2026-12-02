"use client";

import * as React from "react";
import type { TourId } from "@/lib/onboarding/tours";

type TourContextValue = {
  /** Start (or restart) a tour. Safe to call from any page; the tour runs on the current page. */
  startTour: (id: TourId) => void;
  activeTourId: TourId | null;
  isOpen: boolean;
};

const TourContext = React.createContext<TourContextValue>({
  startTour: () => {},
  activeTourId: null,
  isOpen: false,
});

/** Runs product tours (see lib/onboarding/tours.ts). Mounted once in the dashboard shell. */
export function TourProvider({ children }: { children: React.ReactNode }) {
  const [activeTourId, setActiveTourId] = React.useState<TourId | null>(null);
  const startTour = React.useCallback((id: TourId) => setActiveTourId(id), []);
  const value = React.useMemo(
    () => ({ startTour, activeTourId, isOpen: activeTourId !== null }),
    [startTour, activeTourId],
  );
  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

export function useTour(): TourContextValue {
  return React.useContext(TourContext);
}
