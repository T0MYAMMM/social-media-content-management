"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { CheckCircle2, ChevronRight, Circle, RotateCcw } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { PageTitle } from "@/components/shared/page-title";
import { BloomGlyph, SeedGlyph } from "@/components/shared/stage-glyph";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/use-me";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { checklistProgress } from "@/lib/onboarding/get-started";
import { ARTICLE_IDS, articleHref, toursForRole, tourState, type TourState } from "@/lib/onboarding/help";
import type { TourDef } from "@/lib/onboarding/tours";
import { cn } from "@/lib/utils";
import { useLaunchTour } from "./launch-tour";

const PULSE = "/dashboard/admin";

/** The Help hub: getting started, guided tours and how-to articles. Every role sees it. */
export function HelpHub() {
  const { t } = useI18n();
  const h = t.help;
  return (
    <div className="reveal mx-auto max-w-5xl space-y-10">
      <header className="space-y-2">
        <PageTitle>{h.title}</PageTitle>
        <p className="max-w-2xl text-sm text-muted-foreground">{h.intro}</p>
      </header>
      <GettingStarted />
      <Tours />
      <Articles />
    </div>
  );
}

function SectionHeader({
  id,
  title,
  intro,
  aside,
}: {
  id: string;
  title: string;
  intro: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground">{intro}</p>
      </div>
      {aside}
    </div>
  );
}

/** The setup checklist from Pulse: progress as seeds and blooms, and a way back to it. */
function GettingStarted() {
  const { t } = useI18n();
  const g = t.help.checklist;
  const router = useRouter();
  const checklist = useQuery(api.onboarding.checklist);
  const setDismissed = useMutation(api.onboarding.setChecklistDismissed);
  const [busy, setBusy] = React.useState(false);

  const reopen = async () => {
    setBusy(true);
    try {
      await setDismissed({ dismissed: false });
      toast.success(g.reopened);
      router.push(PULSE);
    } catch (err) {
      toast.error(err instanceof Error ? translateServerMessage(err.message, t) : g.failed);
      setBusy(false);
    }
  };

  // A hidden checklist comes back without steps, so there is no progress to show.
  const progress = checklist && !checklist.dismissed ? checklistProgress(checklist.steps) : null;

  return (
    <section id="getting-started" aria-labelledby="help-getting-started" className="scroll-mt-20">
      <div className="rounded-card border border-border/60 bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0 space-y-1.5">
            <h2 id="help-getting-started" className="text-lg font-semibold">
              {g.title}
            </h2>
            <p className="max-w-xl text-sm text-muted-foreground">{g.body}</p>
            {checklist && progress ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2">
                {/* One seed per step; a finished step has bloomed (the Seed to Bloom motif). */}
                <ol className="flex items-center gap-1" aria-label={t.getStarted.progressLabel}>
                  {checklist.steps.map((step) => (
                    <li key={step.id} title={t.getStarted.steps[step.id].title}>
                      {step.done ? (
                        <BloomGlyph size={20} className="text-stage-published-mark" />
                      ) : (
                        <SeedGlyph size={20} className="text-line-strong/50" />
                      )}
                      <span className="sr-only">
                        {t.getStarted.steps[step.id].title}: {step.done ? g.stepDone : g.stepTodo}
                      </span>
                    </li>
                  ))}
                </ol>
                <span className="text-sm font-semibold tabular-nums">
                  {fmt(t.getStarted.progress, { done: progress.done, total: progress.total })}
                </span>
              </div>
            ) : checklist === undefined ? (
              <Skeleton className="mt-2 h-5 w-48" />
            ) : null}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row md:shrink-0">
            {checklist?.dismissed ? (
              <Button onClick={() => void reopen()} disabled={busy}>
                {g.reopen}
              </Button>
            ) : (
              <Button asChild variant={checklist ? "default" : "outline"}>
                <Link href={PULSE}>{g.open}</Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href={articleHref("getting-started")}>{g.readGuide}</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

const STATE_CHIP: Record<TourState, string> = {
  done: "bg-success-tint text-success-ink",
  skipped: "bg-surface-2 text-muted-foreground",
  new: "bg-primary/10 text-accent-ink",
};

function Tours() {
  const { t } = useI18n();
  const tt = t.help.tours;
  const me = useMe();
  const progress = useQuery(api.onboarding.progress);
  const resetTours = useMutation(api.onboarding.resetTours);
  const [resetting, setResetting] = React.useState(false);

  const tours = me ? toursForRole(me.role) : null;
  const anyTaken = !!progress && progress.toursDone.length + progress.toursSkipped.length > 0;

  const reset = async () => {
    setResetting(true);
    try {
      await resetTours({});
      toast.success(tt.resetDone);
    } catch (err) {
      toast.error(err instanceof Error ? translateServerMessage(err.message, t) : tt.resetFailed);
    } finally {
      setResetting(false);
    }
  };

  return (
    <section aria-labelledby="help-tours">
      <SectionHeader
        id="help-tours"
        title={tt.title}
        intro={tt.intro}
        aside={
          <Button variant="ghost" size="sm" onClick={() => void reset()} disabled={!anyTaken || resetting}>
            <RotateCcw aria-hidden />
            {tt.reset}
          </Button>
        }
      />
      {!tours || !progress ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-card" />
          ))}
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tours.map((tour) => (
            <TourCard key={tour.id} tour={tour} state={tourState(tour.id, progress)} />
          ))}
        </ul>
      )}
    </section>
  );
}

function TourCard({ tour, state }: { tour: TourDef; state: TourState }) {
  const { t, f } = useI18n();
  const tt = t.help.tours;
  const copy = tt.items[tour.id];
  const launch = useLaunchTour();
  return (
    <li className="flex flex-col rounded-card border border-border/60 bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold">{copy.title}</h3>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", STATE_CHIP[state])}>
          {tt.state[state]}
        </span>
      </div>
      <p className="mt-1 flex-1 text-sm text-muted-foreground">{copy.body}</p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground tabular-nums">
          {f.plural(tour.steps.length, tt.stepCount)}
        </span>
        <Button
          size="sm"
          variant={state === "done" ? "outline" : "default"}
          onClick={() => launch(tour.id)}
          aria-label={fmt(state === "done" ? tt.replayLabel : tt.startLabel, { tour: copy.title })}
        >
          {state === "done" ? tt.replay : tt.start}
        </Button>
      </div>
    </li>
  );
}

function Articles() {
  const { t } = useI18n();
  const a = t.help.articleList;
  const progress = useQuery(api.onboarding.progress);
  const read = new Set<string>(progress?.articlesRead ?? []);
  const readCount = ARTICLE_IDS.filter((id) => read.has(id)).length;

  return (
    <section aria-labelledby="help-articles">
      <SectionHeader
        id="help-articles"
        title={a.title}
        intro={a.intro}
        aside={
          progress ? (
            <span className="text-sm text-muted-foreground tabular-nums">
              {fmt(a.readCount, { read: readCount, total: ARTICLE_IDS.length })}
            </span>
          ) : undefined
        }
      />
      <ul className="divide-y divide-border/60 overflow-hidden rounded-card border border-border/60 bg-card">
        {ARTICLE_IDS.map((id) => {
          const article = t.help.articles[id];
          const isRead = read.has(id);
          return (
            <li key={id}>
              <Link
                href={articleHref(id)}
                className="group flex items-start gap-3 px-4 py-4 transition hover:bg-accent/40 focus-visible:-outline-offset-2 sm:px-5"
              >
                {isRead ? (
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success-text" aria-hidden />
                ) : (
                  <Circle className="mt-0.5 size-5 shrink-0 text-line-strong/60" aria-hidden />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{article.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{article.summary}</span>
                  <span className="sr-only">{isRead ? a.read : a.unread}</span>
                </span>
                <ChevronRight
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-accent-ink"
                  aria-hidden
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
