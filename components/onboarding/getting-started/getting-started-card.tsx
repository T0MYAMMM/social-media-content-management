"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import { ChevronDown, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { stepTour } from "@/convex/lib/onboarding";
import type { Role } from "@/convex/lib/roles";
import { Button } from "@/components/ui/button";
import { useLaunchTour } from "@/components/help/launch-tour";
import { useCan } from "@/hooks/use-me";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";
import { checklistProgress, getStartedView, growthFor } from "@/lib/onboarding/get-started";
import { cn } from "@/lib/utils";
import { GrowthMark } from "./growth-mark";
import { StepRow } from "./step-row";

const COLLAPSED_KEY = "cadence.getStarted.collapsed";

/** Collapsed state, kept in localStorage. Blocked storage just forgets it on reload. */
function useCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = React.useState(() => {
    try {
      return window.localStorage.getItem(COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggle = React.useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        if (next) window.localStorage.setItem(COLLAPSED_KEY, "1");
        else window.localStorage.removeItem(COLLAPSED_KEY);
      } catch {
        // Blocked storage: the toggle still works for this visit.
      }
      return next;
    });
  }, []);
  return [collapsed, toggle];
}

function subtitleKey(role: Role): "manager" | "editor" | "viewer" {
  if (role === "owner" || role === "admin") return "manager";
  return role;
}

/**
 * Getting-started checklist at the top of Pulse (api.onboarding.checklist).
 * Steps depend on the role. Collapse is remembered per browser; hiding it is
 * stored per member and undone from Help. When every step is done it says
 * "You're all set" once and then stays hidden.
 */
export function GettingStartedCard() {
  const checklist = useQuery(api.onboarding.checklist);
  const setDismissed = useMutation(api.onboarding.setChecklistDismissed);
  const launchTour = useLaunchTour();
  const t = useT();
  const g = t.getStarted;
  const [collapsed, toggleCollapsed] = useCollapsed();
  const [hiding, setHiding] = React.useState(false);
  // Latched once the all-set state shows, so it stays up after the server dismisses it.
  const [allSetShown, setAllSetShown] = React.useState(false);
  const [allSetClosed, setAllSetClosed] = React.useState(false);

  const progress = checklistProgress(checklist?.steps ?? []);
  const view = checklist
    ? getStartedView({ dismissed: checklist.dismissed || hiding, allDone: progress.allDone, allSetShown })
    : "hidden";

  // First time everything is done: show the all-set state and dismiss on the server,
  // so the next visit to Pulse starts without the card.
  const dismissedOnce = React.useRef(false);
  React.useEffect(() => {
    if (view !== "allSet" || allSetShown || dismissedOnce.current) return;
    dismissedOnce.current = true;
    setAllSetShown(true);
    setDismissed({ dismissed: true }).catch(() => {});
  }, [view, allSetShown, setDismissed]);

  if (!checklist || view === "hidden" || allSetClosed) return null;

  if (view === "allSet") {
    return (
      <section
        aria-labelledby="get-started-title"
        role="status"
        className="mb-6 flex items-center gap-4 rounded-lg border border-border bg-card p-4 sm:p-5"
      >
        <GrowthMark growth="bloom" className="border-transparent bg-success-tint text-success-ink" />
        <div className="min-w-0 flex-1">
          <h2 id="get-started-title" className="font-display text-lg font-bold tracking-tight">
            {g.allSet.title}
          </h2>
          <p className="text-sm text-muted-foreground">{g.allSet.body}</p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setAllSetClosed(true)} aria-label={g.allSet.close}>
          <X />
        </Button>
      </section>
    );
  }

  async function hide() {
    setHiding(true);
    try {
      await setDismissed({ dismissed: true });
      toast(g.dismissed);
    } catch {
      setHiding(false);
      toast.error(g.dismissFailed);
    }
  }

  const firstOpen = checklist.steps.find((s) => !s.done)?.id;
  const listId = "get-started-steps";
  // Side by side only when there is a real list; a viewer's single step sits under the header.
  const wide = !collapsed && checklist.steps.length > 2;

  return (
    <section
      aria-labelledby="get-started-title"
      className={cn(
        "mb-6 overflow-hidden rounded-lg border border-border bg-card",
        wide && "lg:grid lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]",
      )}
    >
      <div className={cn("flex flex-col gap-4 p-5 sm:p-6", !collapsed && "bg-surface-2", wide && "lg:border-r lg:border-border")}>
        {/* In the narrow side panel (and on phones) the title drops below the mark and controls. */}
        <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
          <GrowthMark growth={growthFor(progress.done, progress.total)} className={cn(collapsed && "hidden sm:grid")} />
          <div
            className={cn(
              "min-w-0 flex-1",
              !collapsed && (wide ? "order-last basis-full" : "max-sm:order-last max-sm:basis-full"),
            )}
          >
            <h2 id="get-started-title" className="font-display text-xl font-bold tracking-tight">
              {g.title}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{g.subtitle[subtitleKey(checklist.role)]}</p>
          </div>
          <div className="-mt-1 -mr-2 ml-auto flex shrink-0 items-center">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleCollapsed}
              aria-expanded={!collapsed}
              aria-controls={listId}
              aria-label={collapsed ? g.expand : g.collapse}
            >
              <ChevronDown className={cn("transition-transform duration-200", !collapsed && "rotate-180")} />
            </Button>
            <Button variant="ghost" size="icon" onClick={hide} disabled={hiding} aria-label={g.dismiss}>
              <X />
            </Button>
          </div>
        </div>
        <ProgressSegments done={progress.done} total={progress.total} label={g.progressLabel} />
        {!collapsed && <SampleContent />}
      </div>
      {!collapsed && (
        <ul id={listId} className="divide-y divide-border">
          {checklist.steps.map((step) => {
            // Tour steps start the tour (on its own page) instead of only linking there.
            const tourId = stepTour(step.id);
            return (
              <StepRow
                key={step.id}
                id={step.id}
                done={step.done}
                href={step.href}
                primary={step.id === firstOpen}
                onAction={tourId ? () => launchTour(tourId) : undefined}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** One segment per step, filled for the done ones, with "3 of 7 done" beside it. */
function ProgressSegments({ done, total, label }: { done: number; total: number; label: string }) {
  const t = useT();
  const text = fmt(t.getStarted.progress, { done: String(done), total: String(total) });
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={text}
        className="flex h-2 flex-1 gap-1"
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn("h-full flex-1 rounded-full transition-colors duration-300", i < done ? "bg-primary" : "bg-line")}
          />
        ))}
      </div>
      <span className="shrink-0 text-xs font-semibold tabular-nums">{text}</span>
    </div>
  );
}

/** Admin-only shortcut from the old setup banner: load sample content into an empty workspace. */
function SampleContent() {
  const setup = useQuery(api.setup.status);
  const seedSample = useMutation(api.seed.seedSample);
  const canSeed = useCan("manageWorkspace");
  const [busy, setBusy] = React.useState(false);
  const t = useT();
  const s = t.getStarted.sample;

  if (!canSeed || !setup || setup.seeded) return null;

  async function load() {
    setBusy(true);
    try {
      await seedSample();
      toast.success(s.loaded);
    } catch {
      toast.error(s.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-md border border-dashed border-line-strong/60 bg-card p-3.5">
      <p className="text-sm font-semibold">{s.title}</p>
      <p className="mt-0.5 text-sm text-muted-foreground">{s.body}</p>
      <Button size="sm" variant="outline" onClick={load} disabled={busy} className="mt-3">
        {busy && <Loader2 className="animate-spin" aria-hidden />}
        {s.cta}
      </Button>
    </div>
  );
}
