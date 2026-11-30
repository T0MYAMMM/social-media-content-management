"use client";

import * as React from "react";
import { useAction, useMutation } from "convex/react";
import { toast } from "sonner";
import { CalendarClock, ExternalLink, Loader2, RotateCcw, Send, Undo2 } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AMBIGUOUS_CONFIRM_NOTICE, AMBIGUOUS_LOCKED_REASON } from "@/convex/lib/publishState";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import type { ContentItem } from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AmbiguousConfirmDialog } from "../pipeline/AmbiguousConfirmDialog";
import { platformMeta } from "../pipeline/shared";
import { StatusChip } from "../pipeline/StatusChip";
import { AmbiguousFailureNotice } from "./AmbiguousFailureNotice";
import { formatWhen, parseLocalInput, timezoneLabel, toLocalInputValue } from "./schedule";

const MAX_ATTEMPTS = 3;

type Busy = "schedule" | "unschedule" | "publish" | "markPublished";
/** A release action waiting for the user to confirm an ambiguous failure. */
type Pending =
  | { kind: "publish"; notice: string }
  | { kind: "schedule"; notice: string; scheduledAt: number }
  | { kind: "markPublished"; notice: string };

/**
 * Release controls for one content item: schedule (with the timezone spelled
 * out), publish now, unschedule, status chip, failure reason + Retry.
 * `saveFirst` persists the editor's unsaved changes before a release action so
 * the server publishes what is on screen; if that save fails the action stops.
 * A failure that may already be live (`failureAmbiguous`) gets its own notice,
 * and every way out of it goes through a confirm dialog.
 */
export function PublishPanel({ item, saveFirst }: { item: ContentItem; saveFirst: () => Promise<void> }) {
  const scheduleItem = useMutation(api.content.schedule);
  const unscheduleItem = useMutation(api.content.unschedule);
  const setStage = useMutation(api.content.setStage);
  const publishNow = useAction(api.content.publishNow);

  const id = item.id as Id<"contentItems">;
  const [when, setWhen] = React.useState(() => (item.scheduledAt ? toLocalInputValue(item.scheduledAt) : ""));
  const [busy, setBusy] = React.useState<Busy | null>(null);
  // `pending` outlives `confirmOpen` so the dialog keeps its text while it animates closed.
  const [pending, setPending] = React.useState<Pending | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const ask = (p: Pending) => {
    setPending(p);
    setConfirmOpen(true);
  };
  // Browser-only values; this panel only renders client-side (behind the admin gate).
  const [minValue] = React.useState(() => toLocalInputValue(Date.now()));
  const [tz] = React.useState(() => timezoneLabel());

  // Follow server-side changes to the schedule (e.g. publish-now moved it).
  const [seenScheduledAt, setSeenScheduledAt] = React.useState(item.scheduledAt);
  if (item.scheduledAt !== seenScheduledAt) {
    setSeenScheduledAt(item.scheduledAt);
    if (item.scheduledAt) setWhen(toLocalInputValue(item.scheduledAt));
  }

  const locked = item.stage === "publishing" || item.stage === "published";
  const isScheduled = item.stage === "scheduled";
  const isFailed = item.stage === "failed";
  const isAmbiguous = isFailed && Boolean(item.failureAmbiguous);
  const platform = platformMeta(item.platform).label;

  const run = async (kind: Busy, fn: () => Promise<void>) => {
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  /** Persist the editor first. False (after telling the user why) when the save failed. */
  const saveOrStop = async (verb: "published" | "scheduled"): Promise<boolean> => {
    try {
      await saveFirst();
      return true;
    } catch (e) {
      toast.error(`Not ${verb}: your changes could not be saved`, { description: errorMessage(e) });
      return false;
    }
  };

  const doSchedule = (scheduledAt: number, confirmAmbiguous: boolean) =>
    run("schedule", async () => {
      if (!(await saveOrStop("scheduled"))) return;
      try {
        await scheduleItem({ id, scheduledAt, confirmAmbiguous });
      } catch (e) {
        // The server refuses an ambiguous item until the user confirms.
        const notice = errorMessage(e);
        if (!confirmAmbiguous && notice === AMBIGUOUS_CONFIRM_NOTICE) {
          ask({ kind: "schedule", notice, scheduledAt });
          return;
        }
        throw e;
      }
      toast.success(`Scheduled for ${formatWhen(scheduledAt)}`);
    });

  const onSchedule = () => {
    const ts = parseLocalInput(when);
    if (ts === null) {
      toast.error("Pick a valid date and time.");
      return;
    }
    void doSchedule(ts, false);
  };

  const onUnschedule = () =>
    run("unschedule", async () => {
      await unscheduleItem({ id });
      toast.success("Removed from the schedule");
    });

  const doPublishNow = (confirmAmbiguous: boolean) =>
    run("publish", async () => {
      if (!(await saveOrStop("published"))) return;
      const res = await publishNow({ id, confirmAmbiguous });
      if (res.ok) toast.success("Published");
      else if (res.needsConfirm) ask({ kind: "publish", notice: res.notice });
      else toast.error(res.notice);
    });

  const markPublished = () =>
    run("markPublished", async () => {
      await setStage({ id, stage: "published" });
      toast.success("Marked as published");
    });

  const onConfirm = () => {
    if (!pending) return;
    if (pending.kind === "publish") void doPublishNow(true);
    else if (pending.kind === "schedule") void doSchedule(pending.scheduledAt, true);
    else void markPublished();
    setConfirmOpen(false);
  };

  return (
    <div className="space-y-4 p-4 sm:p-5" aria-label="Release">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold tracking-tight">Release</h3>
        <StatusChip stage={item.stage} />
        {item.stage === "scheduled" && item.scheduledAt && (
          <span className="text-xs text-muted-foreground">for {formatWhen(item.scheduledAt)}</span>
        )}
        {item.stage === "published" && item.publishedAt && (
          <span className="text-xs text-muted-foreground">on {formatWhen(item.publishedAt)}</span>
        )}
        {item.stage === "published" && item.permalink && (
          <a
            href={item.permalink}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-brand underline-offset-2 hover:underline"
          >
            View post <ExternalLink className="size-3" />
          </a>
        )}
      </div>

      {item.stage === "publishing" && (
        <p className="text-xs text-muted-foreground">Publishing to {platform} — this can take a minute.</p>
      )}

      {isScheduled && item.lastError && (
        <p className="rounded-md border border-border/60 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          Attempt {item.attempts ?? 1} of {MAX_ATTEMPTS} failed: {item.lastError}
          {item.nextAttemptAt ? ` Retrying after ${formatWhen(item.nextAttemptAt)}.` : ""}
        </p>
      )}

      {isAmbiguous && (
        <AmbiguousFailureNotice
          item={item}
          busy={busy}
          onMarkPublished={() => ask({ kind: "markPublished", notice: AMBIGUOUS_LOCKED_REASON })}
          onPublishAgain={() => void doPublishNow(false)}
        />
      )}

      {isFailed && !isAmbiguous && (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-medium text-destructive">Publishing failed</p>
            <p className="text-xs text-destructive/90">{item.lastError ?? "Unknown error."}</p>
          </div>
          <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void doPublishNow(false)}>
            {busy === "publish" ? <Loader2 className="animate-spin" /> : <RotateCcw />}
            Retry
          </Button>
        </div>
      )}

      {!locked && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1 space-y-1.5">
            <Label htmlFor="studio-schedule">Publish at</Label>
            <Input
              id="studio-schedule"
              type="datetime-local"
              value={when}
              min={minValue}
              onChange={(e) => setWhen(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">Timezone: {tz}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              className="bg-brand text-brand-foreground hover:bg-brand/90"
              disabled={!when || busy !== null}
              onClick={onSchedule}
            >
              {busy === "schedule" ? <Loader2 className="animate-spin" /> : <CalendarClock />}
              {isScheduled || isFailed ? "Reschedule" : "Schedule"}
            </Button>
            {(isScheduled || isFailed) && !isAmbiguous && (
              <Button variant="ghost" disabled={busy !== null} onClick={onUnschedule}>
                <Undo2 />
                Unschedule
              </Button>
            )}
            {!isFailed && (
              <Button variant="outline" disabled={busy !== null} onClick={() => void doPublishNow(false)}>
                {busy === "publish" ? <Loader2 className="animate-spin" /> : <Send />}
                Publish now
              </Button>
            )}
          </div>
        </div>
      )}

      <AmbiguousConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        notice={pending?.notice ?? ""}
        {...confirmCopy(pending, platform)}
        onConfirm={onConfirm}
      />
    </div>
  );
}

/** Title, consequence and button label for each confirm step. */
function confirmCopy(
  pending: Pending | null,
  platform: string,
): { title: string; consequence: string; confirmLabel: string } {
  switch (pending?.kind) {
    case "schedule":
      return {
        title: "Reschedule this post?",
        consequence: `If it is already on ${platform}, it will be posted a second time on ${formatWhen(pending.scheduledAt)}.`,
        confirmLabel: "Reschedule",
      };
    case "markPublished":
      return {
        title: "Mark as published?",
        consequence: `Only confirm if you can see the post on ${platform}. Cadence will record it as published and stop treating it as failed.`,
        confirmLabel: "Mark published",
      };
    default:
      return {
        title: "Publish this post again?",
        consequence: `If it is already on ${platform}, this creates a duplicate post.`,
        confirmLabel: "Publish again",
      };
  }
}
