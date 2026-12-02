"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { SproutGlyph } from "@/components/shared/stage-glyph";
import { RoleBadge } from "@/components/settings/role-badge";
import { useTour } from "@/components/onboarding/tour/provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useOnboardingOverlay } from "@/hooks/use-onboarding-overlay";
import { useMe } from "@/hooks/use-me";
import { usableBrandName } from "@/lib/brand";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";
import { shouldShowWelcome } from "@/lib/onboarding/get-started";

// Radix closes the dialog over ~200 ms; the tour starts after that so it can
// take focus and is not covered by the closing overlay.
const TOUR_DELAY_MS = 250;

/**
 * First-visit welcome for invited members (not the owner): which role they
 * have, what it allows (the Settings role guide copy) and an offer to take
 * the Pulse tour. Shown once per member (progress.welcomeSeenAt).
 */
export function WelcomeDialog() {
  const me = useMe();
  const progress = useQuery(api.onboarding.progress);
  const settings = useQuery(api.settings.get);
  const markWelcomeSeen = useMutation(api.onboarding.markWelcomeSeen);
  const { startTour } = useTour();
  const t = useT();
  const w = t.welcome;
  const [closed, setClosed] = React.useState(false);

  const open =
    !closed && !!me && progress !== undefined && shouldShowWelcome({ role: me.role, welcomeSeenAt: progress.welcomeSeenAt });
  useOnboardingOverlay(open);

  // Pending tour start, cleared if the page unmounts first.
  const tourTimer = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(tourTimer.current), []);

  function close(takeTour: boolean) {
    setClosed(true);
    markWelcomeSeen().catch(() => {});
    if (takeTour) tourTimer.current = window.setTimeout(() => startTour("pulse"), TOUR_DELAY_MS);
  }

  if (!me || me.role === "owner") return null;
  const workspace = usableBrandName(settings?.siteName) ?? w.fallbackWorkspace;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close(false)}>
      <DialogContent className="gap-5 rounded-lg sm:max-w-md">
        <DialogHeader className="items-start gap-3 text-left">
          <span
            aria-hidden
            className="grid size-12 place-items-center rounded-md border border-border bg-surface-2 text-accent-ink"
          >
            <SproutGlyph size={28} />
          </span>
          <DialogTitle className="font-display text-2xl leading-tight font-bold tracking-tight">
            {fmt(w.title, { workspace })}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2 text-sm">
            {w.joinedAs} <RoleBadge role={me.role} />
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-md bg-surface-2 p-4">
          <p className="text-sm font-semibold">{w.canDo}</p>
          <p className="mt-1 text-sm leading-6">{t.settingsArea.users.guide[me.role]}</p>
        </div>
        <p className="text-sm text-muted-foreground">{w.tourHint}</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            {w.later}
          </Button>
          <Button onClick={() => close(true)}>{w.takeTour}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
