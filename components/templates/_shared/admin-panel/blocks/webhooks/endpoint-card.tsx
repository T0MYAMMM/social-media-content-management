"use client";

import * as React from "react";
import { useMutation } from "convex/react";
import { AlertTriangle, KeyRound, ListChecks, Loader2, CirclePause, MoreHorizontal, Pencil, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { CopyButton } from "@/components/shared/copy-button";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { cn } from "@/lib/utils";
import { TONES } from "../../ui/tones";
import { endpointName, eventLabel, type Endpoint } from "./types";

export type EndpointAction = "edit" | "rotate" | "remove" | "deliveries";

const STATE_TONE = { on: TONES.success, off: TONES.neutral, failing: TONES.danger, paused: TONES.danger } as const;

/**
 * One endpoint: name and state, the full URL (wraps, with copy), its events,
 * then delivery health. The on/off switch, test and menu sit to the right on
 * wide screens and under the details on narrow ones.
 */
export function EndpointCard({
  endpoint: e,
  onAction,
}: {
  endpoint: Endpoint;
  onAction: (action: EndpointAction, endpoint: Endpoint) => void;
}) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.webhooks.endpoint;
  const setActive = useMutation(api.webhooks.setActive);
  const sendTest = useMutation(api.webhooks.sendTest);
  const [busy, setBusy] = React.useState<"toggle" | "test" | null>(null);
  const name = endpointName(e);
  const switchId = `webhook-on-${e._id}`;

  const toggle = async (active: boolean) => {
    setBusy("toggle");
    try {
      await setActive({ id: e._id, active });
      toast.success(active ? (e.pausedAt !== null ? c.resumed : c.turnedOn) : c.turnedOff);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy("test");
    try {
      await sendTest({ id: e._id });
      toast.success(c.testQueued);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };

  // Auto-paused: Cadence turned it off after too many failures in a row.
  const pausedAt = e.active ? null : e.pausedAt;
  const state = pausedAt !== null ? "paused" : !e.active ? "off" : e.unhealthy ? "failing" : "on";
  const tone = STATE_TONE[state];

  return (
    <Card className={cn("gap-0 p-0", (pausedAt !== null || (e.unhealthy && e.active)) && "border-stage-failed-mark/60")}>
      <div className="grid gap-4 p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h3 className="min-w-0 text-base font-semibold break-words">{name}</h3>
            <Badge variant="outline" className={cn("gap-1.5", tone.badge)}>
              <span className={cn("size-1.5 rounded-full", tone.dot)} aria-hidden />
              {c.statuses[state]}
            </Badge>
          </div>

          <div className="flex items-start gap-1">
            <code className="min-w-0 flex-1 py-3 font-mono text-xs break-all text-muted-foreground">{e.url}</code>
            <CopyButton value={e.url} label={c.copyUrl} className="-my-0.5 shrink-0" />
          </div>

          <ul className="flex flex-wrap gap-1.5" aria-label={t.adminBlocks.webhooks.form.events}>
            {e.events.map((ev) => (
              <li key={ev}>
                <Badge variant="outline" className="font-normal">
                  {eventLabel(t, ev)}
                </Badge>
              </li>
            ))}
          </ul>

          {pausedAt !== null ? (
            <div className={cn("flex items-start gap-2 rounded-md px-3 py-2 text-sm", TONES.danger.badge)}>
              <CirclePause className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div className="min-w-0 space-y-1">
                <p className="font-medium">
                  {e.pausedReason ? translateServerMessage(e.pausedReason, t) : c.statuses.paused}
                </p>
                <p>
                  {fmt(c.pausedAt, { time: f.relative(pausedAt) })} {c.pausedHelp}
                </p>
              </div>
            </div>
          ) : e.unhealthy ? (
            <p className={cn("flex items-start gap-2 text-sm", TONES.danger.text)}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {f.plural(e.consecutiveFailures, c.failing)}
            </p>
          ) : null}

          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>{e.lastSuccessAt ? fmt(c.lastSuccess, { time: f.relative(e.lastSuccessAt) }) : c.neverDelivered}</span>
            <span aria-hidden>·</span>
            <span className="font-mono">{fmt(c.secret, { hint: e.secretHint })}</span>
            <span aria-hidden>·</span>
            <span>
              {e.createdByName
                ? fmt(c.addedBy, { name: e.createdByName, date: f.date(e.createdAt) })
                : fmt(c.addedOn, { date: f.date(e.createdAt) })}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t pt-3 md:border-t-0 md:pt-0">
          <div className="flex min-h-11 items-center gap-2 pr-1">
            <Switch
              id={switchId}
              checked={e.active}
              disabled={busy === "toggle"}
              onCheckedChange={(v) => void toggle(v)}
              aria-label={fmt(c.toggle, { name })}
            />
            <label htmlFor={switchId} className="text-sm font-medium" aria-hidden>
              {e.active ? c.statuses.on : c.statuses.off}
            </label>
          </div>
          <Button variant="outline" onClick={() => void test()} disabled={busy === "test"}>
            {busy === "test" ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
            {c.sendTest}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-11" aria-label={fmt(c.more, { name })}>
                <MoreHorizontal aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onAction("edit", e)}>
                <Pencil aria-hidden />
                {c.edit}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onAction("deliveries", e)}>
                <ListChecks aria-hidden />
                {c.viewDeliveries}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onAction("rotate", e)}>
                <KeyRound aria-hidden />
                {c.rotate}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => onAction("remove", e)}>
                <Trash2 aria-hidden />
                {c.delete}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </Card>
  );
}
