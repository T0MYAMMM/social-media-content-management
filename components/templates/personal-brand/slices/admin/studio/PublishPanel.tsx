"use client";

import * as React from "react";
import { useAction, useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { toast } from "sonner";
import { CalendarClock, ExternalLink, Loader2, RotateCcw, Send, Undo2 } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import type { ContentItem } from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusChip } from "../pipeline/StatusChip";
import { formatWhen, parseLocalInput, timezoneLabel, toLocalInputValue } from "./schedule";

const MAX_ATTEMPTS = 3;

/**
 * Release controls for one content item: schedule (with the timezone spelled
 * out), publish now, unschedule, status chip, failure reason + Retry.
 * `saveFirst` persists the editor's unsaved changes before a release action so
 * the server publishes what is on screen; if that save fails the action stops.
 */
export function PublishPanel({ item, saveFirst }: { item: ContentItem; saveFirst: () => Promise<void> }) {
  const scheduleItem = useMutation(api.content.schedule);
  const unscheduleItem = useMutation(api.content.unschedule);
  const publishNow = useAction(api.content.publishNow);

  const id = item.id as Id<"contentItems">;
  const [when, setWhen] = React.useState(() => (item.scheduledAt ? toLocalInputValue(item.scheduledAt) : ""));
  const [busy, setBusy] = React.useState<"schedule" | "unschedule" | "publish" | null>(null);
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

  const run = async (kind: NonNullable<typeof busy>, fn: () => Promise<void>) => {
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

  const onSchedule = () =>
    run("schedule", async () => {
      const ts = parseLocalInput(when);
      if (ts === null) throw new ConvexError("Pick a valid date and time.");
      if (!(await saveOrStop("scheduled"))) return;
      await scheduleItem({ id, scheduledAt: ts });
      toast.success(`Scheduled for ${formatWhen(ts)}`);
    });

  const onUnschedule = () =>
    run("unschedule", async () => {
      await unscheduleItem({ id });
      toast.success("Removed from the schedule");
    });

  const onPublishNow = () =>
    run("publish", async () => {
      if (!(await saveOrStop("published"))) return;
      const res = await publishNow({ id });
      if (res.ok) toast.success("Published");
      else toast.error(res.notice);
    });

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
        <p className="text-xs text-muted-foreground">Publishing to {item.platform} — this can take a minute.</p>
      )}

      {isScheduled && item.lastError && (
        <p className="rounded-md border border-border/60 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          Attempt {item.attempts ?? 1} of {MAX_ATTEMPTS} failed: {item.lastError}
          {item.nextAttemptAt ? ` Retrying after ${formatWhen(item.nextAttemptAt)}.` : ""}
        </p>
      )}

      {isFailed && (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-medium text-destructive">Publishing failed</p>
            <p className="text-xs text-destructive/90">{item.lastError ?? "Unknown error."}</p>
          </div>
          <Button size="sm" variant="outline" disabled={busy !== null} onClick={onPublishNow}>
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
            {(isScheduled || isFailed) && (
              <Button variant="ghost" disabled={busy !== null} onClick={onUnschedule}>
                <Undo2 />
                Unschedule
              </Button>
            )}
            {!isFailed && (
              <Button variant="outline" disabled={busy !== null} onClick={onPublishNow}>
                {busy === "publish" ? <Loader2 className="animate-spin" /> : <Send />}
                Publish now
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
