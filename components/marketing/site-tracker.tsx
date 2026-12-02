"use client";

import * as React from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { deviceClass, isBotUserAgent, type CtaId } from "@/convex/lib/siteAnalytics";
import { sessionIdFor } from "@/lib/site-session";

type TrackCta = (cta: CtaId) => void;

const REMOUNT_WINDOW_MS = 2000;
let lastPageview: { path: string; at: number } | null = null;

const TrackCtaContext = React.createContext<TrackCta>(() => {});

/** Counts a click on one of the marketing CTAs. A no-op outside SiteTracker. */
export function useTrackCta(): TrackCta {
  return React.useContext(TrackCtaContext);
}

function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Never in the dashboard; bots (and browsers with no user agent) are skipped. */
function shouldTrack(): boolean {
  const path = window.location.pathname;
  if (path === "/dashboard" || path.startsWith("/dashboard/")) return false;
  return !isBotUserAgent(navigator.userAgent);
}

/**
 * First-party analytics for the public marketing pages: one page view on
 * mount and a click event per CTA (siteAnalytics:track). Fails silently, so
 * a blocked or offline call never affects the page.
 */
export function SiteTracker({ children }: { children: React.ReactNode }) {
  const track = useMutation(api.siteAnalytics.track);

  const send = React.useCallback(
    (event: { type: "pageview" } | { type: "cta"; cta: CtaId }) => {
      try {
        if (!shouldTrack()) return;
        void track({
          ...event,
          path: window.location.pathname,
          sessionId: sessionIdFor(sessionStore(), Date.now()),
          referrer: event.type === "pageview" && document.referrer ? document.referrer : undefined,
          device: deviceClass(navigator.userAgent),
        }).catch(() => {});
      } catch {
        // Analytics must never break the page.
      }
    },
    [track],
  );

  // One page view per visit. The page mounts twice on load (ConvexClientProvider
  // moves its children under the auth provider once mounted, and dev mode runs
  // effects twice), so a repeat for the same path within a moment is dropped.
  React.useEffect(() => {
    const path = window.location.pathname;
    const now = Date.now();
    if (lastPageview && lastPageview.path === path && now - lastPageview.at < REMOUNT_WINDOW_MS) return;
    lastPageview = { path, at: now };
    send({ type: "pageview" });
  }, [send]);

  const trackCta = React.useCallback<TrackCta>((cta) => send({ type: "cta", cta }), [send]);
  return <TrackCtaContext.Provider value={trackCta}>{children}</TrackCtaContext.Provider>;
}
