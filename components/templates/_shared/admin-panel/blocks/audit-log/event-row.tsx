"use client";

import * as React from "react";
import { ChevronDown, ChevronRight, History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ACTION_META, SEVERITY_META } from "./seed";
import { DiffTree } from "./diff-tree";
import type { AuditEventRow, AuditSeverity } from "./types";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";

export function EventRow({
  event,
  expanded,
  onToggleExpand,
}: {
  event: AuditEventRow;
  expanded?: boolean;
  onToggleExpand?: () => void;
}) {
  const action = ACTION_META[event.action];
  const sev = SEVERITY_META[event.severity];
  const expandable = !!event.diff && Object.keys(event.diff).length > 0;
  const isExpanded = !!expanded && expandable;
  const { t, f } = useI18n();
  const c = t.adminBlocks.auditLog;

  return (
    <div className="px-4 py-3">
      <Button
        type="button"
        variant="ghost"
        onClick={expandable ? onToggleExpand : undefined}
        disabled={!expandable}
        aria-expanded={isExpanded}
        aria-label={expandable ? fmt(isExpanded ? c.collapseDiff : c.expandDiff, { entity: event.entityLabel }) : undefined}
        className={
          "flex h-auto w-full items-start justify-start gap-3 whitespace-normal rounded p-0 text-left font-normal " +
          (expandable ? "-mx-4 -my-3 cursor-pointer px-4 py-3 hover:bg-muted/30" : "hover:bg-transparent disabled:opacity-100")
        }
      >
        <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
          {event.actor.initials}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-medium">{event.actor.name}</span>
            <Badge variant="outline" className={"text-xs uppercase " + action.tone}>
              {c.actions[event.action]}
            </Badge>
            <span className="text-muted-foreground">{event.entityType}</span>
            <ChevronRight className="size-3 text-muted-foreground/50" />
            <span className="truncate">{event.entityLabel}</span>
            {event.severity !== "info" && (
              <Badge variant="outline" className={"text-xs uppercase " + sev.tone}>
                {c.severities[event.severity]}
              </Badge>
            )}
            {expandable && (
              <ChevronDown
                className={
                  "ml-auto size-3 text-muted-foreground transition-transform " +
                  (isExpanded ? "rotate-180" : "")
                }
                aria-hidden
              />
            )}
          </div>
          {event.diffSummary && (
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {event.diffSummary}
            </p>
          )}
          <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            <History className="size-3" />
            <time dateTime={event.at}>{f.relative(new Date(event.at).getTime())}</time>
            {event.ipAddress && (
              <>
                <span>·</span>
                <span className="font-mono">{event.ipAddress}</span>
              </>
            )}
            <span>·</span>
            <span className="font-mono">{event.entityId}</span>
          </div>
        </div>
      </Button>
      {isExpanded && event.diff && (
        <div className="ml-10">
          <DiffTree diff={event.diff} />
        </div>
      )}
    </div>
  );
}

export function SeverityCard({
  tone,
  label,
  count,
  icon: Icon,
}: {
  tone: AuditSeverity;
  label: string;
  count: number;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="flex items-center gap-2">
        <Icon className="size-3.5 text-muted-foreground" />
        <span className="text-xs font-medium">{label}</span>
        <Badge variant="outline" className={"ml-auto text-xs uppercase " + SEVERITY_META[tone].tone}>
          {count}
        </Badge>
      </div>
    </div>
  );
}

