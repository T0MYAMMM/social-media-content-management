"use client";

import * as React from "react";
import { useAction, useMutation } from "convex/react";
import { toast } from "sonner";
import { CalendarClock, ExternalLink, Loader2, RotateCcw, Send, Undo2 } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AMBIGUOUS_CONFIRM_NOTICE, AMBIGUOUS_LOCKED_REASON } from "@/convex/lib/publishState";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import type { ContentItem, Platform } from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DateTimePicker } from "@/components/shared/date-time-picker";
import { AmbiguousConfirmDialog } from "../pipeline/AmbiguousConfirmDialog";
import { platformMeta } from "../pipeline/shared";
import { StatusChip } from "../pipeline/StatusChip";
import { AmbiguousFailureNotice } from "./AmbiguousFailureNotice";
import { forgetQuotas, QuotaMeter } from "./QuotaMeter";
import { formatWhen, timezoneLabel } from "./schedule";
import { ConvexError } from "convex/values";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";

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
export function PublishPanel({
  item,
  platform: draftPlatform,
  saveFirst,
  readOnly = false,
}: {
  item: ContentItem;
  /** The platform chosen in the editor, which may not be saved yet (for the quota meter). */
  platform: Platform;
  saveFirst: () => Promise<void>;
  /** Viewers: release status only, no schedule or publish controls. */
  readOnly?: boolean;
}) {
  const scheduleItem = useMutation(api.content.schedule);
  const unscheduleItem = useMutation(api.content.unschedule);
  const setStage = useMutation(api.content.setStage);
  const publishNow = useAction(api.content.publishNow);

  const { t, f } = useI18n();
  const p = t.publish;
  const when$ = (ts: number) => formatWhen(ts, f.tag);
  const id = item.id as Id<"contentItems">;
  const [when, setWhen] = React.useState<number | null>(item.scheduledAt ?? null);
  const [busy, setBusy] = React.useState<Busy | null>(null);
  // Changes after each publish attempt, so the quota meter reads again.
  const [quotaRefresh, setQuotaRefresh] = React.useState(0);
  // `pending` outlives `confirmOpen` so the dialog keeps its text while it animates closed.
  const [pending, setPending] = React.useState<Pending | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const ask = (p: Pending) => {
    setPending(p);
    setConfirmOpen(true);
  };
  // Browser-only values; this panel only renders client-side (behind the admin gate).
  // `min` for the picker: now, refreshed each time the picker opens.
  const [minValue, setMinValue] = React.useState(() => Date.now());
  const [tz] = React.useState(() => timezoneLabel(new Date(), p.localTime));

  // Follow server-side changes to the schedule (e.g. publish-now moved it).
  const [seenScheduledAt, setSeenScheduledAt] = React.useState(item.scheduledAt);
  if (item.scheduledAt !== seenScheduledAt) {
    setSeenScheduledAt(item.scheduledAt);
    if (item.scheduledAt) setWhen(item.scheduledAt);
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
      toast.error(errorMessage(e, t));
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
      toast.error(verb === "published" ? p.notPublished : p.notScheduled, { description: errorMessage(e, t) });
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
        const raw = e instanceof ConvexError && typeof e.data === "string" ? e.data : "";
        if (!confirmAmbiguous && raw === AMBIGUOUS_CONFIRM_NOTICE) {
          ask({ kind: "schedule", notice: errorMessage(e, t), scheduledAt });
          return;
        }
        throw e;
      }
      toast.success(fmt(p.scheduledFor, { when: when$(scheduledAt) }));
    });

  const onSchedule = () => {
    if (when === null) {
      toast.error(p.invalidWhen);
      return;
    }
    void doSchedule(when, false);
  };

  const onUnschedule = () =>
    run("unschedule", async () => {
      await unscheduleItem({ id });
      toast.success(p.unscheduled);
    });

  const doPublishNow = (confirmAmbiguous: boolean) =>
    run("publish", async () => {
      if (!(await saveOrStop("published"))) return;
      const res = await publishNow({ id, confirmAmbiguous }).finally(() => {
        forgetQuotas();
        setQuotaRefresh((n) => n + 1);
      });
      if (res.ok) toast.success(p.published);
      else if (res.needsConfirm) ask({ kind: "publish", notice: translateServerMessage(res.notice, t) });
      else toast.error(translateServerMessage(res.notice, t));
    });

  const markPublished = () =>
    run("markPublished", async () => {
      await setStage({ id, stage: "published" });
      toast.success(p.markedPublished);
    });

  const onConfirm = () => {
    if (!pending) return;
    if (pending.kind === "publish") void doPublishNow(true);
    else if (pending.kind === "schedule") void doSchedule(pending.scheduledAt, true);
    else void markPublished();
    setConfirmOpen(false);
  };

  return (
    <div data-tour="studio.publish" className="space-y-4 p-4 sm:p-5" aria-label={p.release}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold tracking-tight">{p.release}</h3>
        <StatusChip stage={item.stage} />
        {item.stage === "scheduled" && item.scheduledAt && (
          <span className="text-xs text-muted-foreground">{fmt(p.forWhen, { when: when$(item.scheduledAt) })}</span>
        )}
        {item.stage === "published" && item.publishedAt && (
          <span className="text-xs text-muted-foreground">{fmt(p.onWhen, { when: when$(item.publishedAt) })}</span>
        )}
        {item.stage === "published" && item.permalink && (
          <a
            href={item.permalink}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-accent-ink underline underline-offset-2"
          >
            {p.viewPost} <ExternalLink className="size-3" />
          </a>
        )}
      </div>

      {item.stage === "publishing" && (
        <p className="text-xs text-muted-foreground">{fmt(p.publishingTo, { platform })}</p>
      )}

      {isScheduled && item.lastError && (
        <p className="rounded-md border border-border/60 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {fmt(p.attemptFailed, {
            attempt: item.attempts ?? 1,
            max: MAX_ATTEMPTS,
            error: translateServerMessage(item.lastError, t),
          })}
          {item.nextAttemptAt ? fmt(p.retryingAfter, { when: when$(item.nextAttemptAt) }) : ""}
        </p>
      )}

      {isAmbiguous && (
        <AmbiguousFailureNotice
          item={item}
          busy={busy}
          onMarkPublished={() => ask({ kind: "markPublished", notice: translateServerMessage(AMBIGUOUS_LOCKED_REASON, t) })}
          onPublishAgain={() => void doPublishNow(false)}
          readOnly={readOnly}
        />
      )}

      {isFailed && !isAmbiguous && (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-md bg-stage-failed-fill px-3 py-2 text-stage-failed-ink">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold">{p.failed}</p>
            <p className="text-xs">{item.lastError ? translateServerMessage(item.lastError, t) : p.unknownError}</p>
          </div>
          {!readOnly && (
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void doPublishNow(false)}>
              {busy === "publish" ? <Loader2 className="animate-spin" /> : <RotateCcw />}
              {p.retry}
            </Button>
          )}
        </div>
      )}

      {!locked && !readOnly && (
        // Label, then one row: the compact date-time trigger with the timezone
        // inline, and the actions beside it (they wrap below on narrow panels).
        // Schedule is the primary action; Publish now the secondary outline,
        // Unschedule a quiet ghost.
        <div className="space-y-1.5">
          <Label htmlFor="studio-schedule">{p.publishAt}</Label>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <DateTimePicker
              id="studio-schedule"
              value={when}
              min={minValue}
              onOpenChange={(open) => open && setMinValue(Date.now())}
              onChange={setWhen}
              hint={fmt(p.timezone, { tz })}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={when === null || busy !== null} onClick={onSchedule}>
                {busy === "schedule" ? <Loader2 className="animate-spin" /> : <CalendarClock />}
                {isScheduled || isFailed ? p.reschedule : p.schedule}
              </Button>
              {!isFailed && (
                <Button variant="outline" disabled={busy !== null} onClick={() => void doPublishNow(false)}>
                  {busy === "publish" ? <Loader2 className="animate-spin" /> : <Send />}
                  {p.publishNow}
                </Button>
              )}
              {(isScheduled || isFailed) && !isAmbiguous && (
                <Button variant="ghost" disabled={busy !== null} onClick={onUnschedule}>
                  <Undo2 />
                  {p.unschedule}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {!readOnly && <QuotaMeter platform={draftPlatform} refresh={quotaRefresh} />}

      <AmbiguousConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        notice={pending?.notice ?? ""}
        {...confirmCopy(pending, platform, t, when$)}
        onConfirm={onConfirm}
      />
    </div>
  );
}

/** Title, consequence and button label for each confirm step. */
function confirmCopy(
  pending: Pending | null,
  platform: string,
  t: Dictionary,
  when$: (ts: number) => string,
): { title: string; consequence: string; confirmLabel: string } {
  const p = t.publish;
  switch (pending?.kind) {
    case "schedule":
      return {
        title: p.rescheduleTitle,
        consequence: fmt(p.rescheduleConsequence, { platform, when: when$(pending.scheduledAt) }),
        confirmLabel: p.reschedule,
      };
    case "markPublished":
      return {
        title: p.markTitle,
        consequence: fmt(p.markConsequence, { platform }),
        confirmLabel: p.markConfirm,
      };
    default:
      return {
        title: p.againTitle,
        consequence: fmt(p.againConsequence, { platform }),
        confirmLabel: p.againConfirm,
      };
  }
}
