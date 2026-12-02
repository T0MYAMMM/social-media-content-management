"use client";

import * as React from "react";
import type { FunctionReturnType } from "convex/server";
import { ChevronDown, Info, ShieldAlert, TriangleAlert, Cog } from "lucide-react";
import type { api } from "@/convex/_generated/api";
import type { AuditSeverity } from "@/convex/lib/audit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { TONES, type ToneKey } from "@/components/templates/_shared/admin-panel/ui/tones";
import type { IconComponent } from "@/components/templates/_shared/types/common";
import {
  actionLabel,
  actorLabel,
  fieldLabel,
  severityLabel,
  entrySummaryText,
  targetLabel,
  valueText,
} from "@/lib/audit-text";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

export type AuditRowData = FunctionReturnType<typeof api.audit.list>["items"][number];

export const SEVERITY_STYLE: Record<AuditSeverity, { tone: ToneKey; icon: IconComponent }> = {
  info: { tone: "neutral", icon: Info },
  warn: { tone: "warn", icon: TriangleAlert },
  alert: { tone: "danger", icon: ShieldAlert },
};

/** Columns shared by the header row and every entry (desktop). */
export const AUDIT_GRID = "lg:grid-cols-[7rem_11rem_12rem_minmax(0,1fr)_2.75rem]";

function initials(name: string): string {
  const parts = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

/** One audit entry: when, who, what, on which target, with its changes on demand. */
export function AuditRow({ row }: { row: AuditRowData }) {
  const { t, f } = useI18n();
  const a = t.audit;
  const [open, setOpen] = React.useState(false);
  const style = SEVERITY_STYLE[row.severity];
  const SeverityIcon = style.icon;
  const actor = actorLabel(row.actor.label, t);
  const target = targetLabel(row.target, t);
  const summary = entrySummaryText(row, t, f);
  const changes = row.changes;
  const diffId = `audit-diff-${row._id}`;

  return (
    <Collapsible asChild open={open} onOpenChange={setOpen}>
      <li>
        <div className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 px-5 py-4", AUDIT_GRID)}>
          <time
            dateTime={new Date(row.ts).toISOString()}
            className="order-2 text-right text-sm tabular-nums lg:order-none lg:text-left"
          >
            {f.date(row.ts, { day: "numeric", month: "short" })}
            <span className="block text-xs text-muted-foreground">{f.time(row.ts)}</span>
          </time>

          <div className="order-4 flex min-w-0 items-center gap-2.5 lg:order-none">
            <span
              aria-hidden
              className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-accent-ink"
            >
              {row.actor.id ? initials(actor) : <Cog className="size-4" />}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{actor}</p>
              {row.actor.role ? <p className="text-xs text-muted-foreground">{t.roles[row.actor.role]}</p> : null}
            </div>
          </div>

          <div className="order-1 min-w-0 lg:order-none">
            <Badge
              variant="outline"
              className={cn("h-auto max-w-full gap-1.5 py-1 text-left whitespace-normal", TONES[style.tone].badge)}
            >
              <SeverityIcon aria-hidden />
              <span className="sr-only">{severityLabel(row.severity, t)}: </span>
              {actionLabel(row.action, t)}
            </Badge>
          </div>

          <div className="order-3 col-span-2 min-w-0 lg:order-none lg:col-span-1">
            <p className="text-sm font-medium break-words">{target}</p>
            {summary ? <p className="text-sm break-words text-muted-foreground">{summary}</p> : null}
          </div>

          <div className="order-5 col-span-2 lg:order-none lg:col-span-1 lg:justify-self-end">
            {changes.length > 0 ? (
              <CollapsibleTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-3 text-muted-foreground lg:ml-0 lg:size-9 lg:p-0"
                  aria-controls={diffId}
                >
                  <ChevronDown className={cn("transition-transform", open && "rotate-180")} aria-hidden />
                  <span className="lg:sr-only">
                    {open ? a.hideChanges : f.plural(changes.length, a.showChanges)}
                  </span>
                </Button>
              </CollapsibleTrigger>
            ) : null}
          </div>
        </div>

        {changes.length > 0 ? (
          <CollapsibleContent id={diffId} className="px-5 pb-4">
            <ChangeList changes={changes} caption={fmt(a.changesFor, { target })} />
          </CollapsibleContent>
        ) : null}
      </li>
    </Collapsible>
  );
}

function ChangeValue({ field, value, kind }: { field: string; value: string | undefined; kind: "before" | "after" }) {
  const { t, f } = useI18n();
  const text = valueText(field, value, t, f);
  return (
    <div
      className={cn(
        "min-w-0 border-l-2 pl-3 text-sm",
        kind === "before" ? "border-stage-failed-mark" : "border-success-mark",
      )}
    >
      <span className="block text-xs text-muted-foreground sm:sr-only">{kind === "before" ? t.audit.before : t.audit.after}</span>
      {text === null ? (
        <span className="text-muted-foreground italic">{t.audit.emptyValue}</span>
      ) : (
        <span className="break-words whitespace-pre-wrap">{text}</span>
      )}
    </div>
  );
}

/** The fields an entry changed, before and after, wrapping long values. */
function ChangeList({ changes, caption }: { changes: AuditRowData["changes"]; caption: string }) {
  const t = useI18n().t;
  const a = t.audit;
  return (
    <section aria-label={caption} className="rounded-lg border bg-surface-2/40 lg:ml-[18rem]">
      <div
        aria-hidden
        className="hidden grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] gap-4 border-b px-4 py-2 text-xs font-medium text-muted-foreground sm:grid"
      >
        <span>{a.field}</span>
        <span>{a.before}</span>
        <span>{a.after}</span>
      </div>
      <ul className="divide-y">
        {changes.map((c, i) => (
          <li key={`${c.field}-${i}`} className="grid gap-2 px-4 py-3 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] sm:gap-4">
            <span className="text-sm font-medium break-words">{fieldLabel(c.field, t)}</span>
            <ChangeValue field={c.field} value={c.before} kind="before" />
            <ChangeValue field={c.field} value={c.after} kind="after" />
          </li>
        ))}
      </ul>
    </section>
  );
}
