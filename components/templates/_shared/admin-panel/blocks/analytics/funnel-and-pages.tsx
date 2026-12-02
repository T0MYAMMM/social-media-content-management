"use client";

import * as React from "react";
import { Clock, MousePointerClick } from "lucide-react";
import { FUNNEL, TOP_PAGES } from "./seed";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";

/** Dictionary key for each funnel step id. */
const STEP_KEY: Record<string, "visit" | "scroll" | "ctaView" | "ctaClick" | "formSubmit"> = {
  visit: "visit",
  scroll: "scroll",
  "cta-view": "ctaView",
  "cta-click": "ctaClick",
  "form-submit": "formSubmit",
};

export function FunnelList() {
  const { t, f } = useI18n();
  const a = t.adminBlocks.analytics;
  const top = FUNNEL[0]?.count ?? 1;
  return (
    <ol className="space-y-2">
      {FUNNEL.map((s, i) => {
        const pct = (s.count / top) * 100;
        const dropPct = i === 0 ? null : 100 - (s.count / (FUNNEL[i - 1]?.count ?? top)) * 100;
        return (
          <li key={s.id} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{STEP_KEY[s.id] ? a.funnelSteps[STEP_KEY[s.id]] : s.label}</span>
              <span className="font-mono tabular-nums text-muted-foreground">
                {f.number(s.count)}
                {dropPct !== null && (
                  <span className="ml-2 text-danger-text">−{f.percent(dropPct / 100, 0)}</span>
                )}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-chart-1"
                style={{ width: `${pct}%` }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function TopPagesTable() {
  const { t, f } = useI18n();
  const formatDuration = (sec: number) =>
    fmt(t.adminBlocks.analytics.duration, { m: Math.floor(sec / 60), s: (sec % 60).toString().padStart(2, "0") });
  return (
    <div className="divide-y rounded-lg border bg-card">
      {TOP_PAGES.map((p) => (
        <div key={p.path} className="flex items-center gap-3 px-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">{p.title}</p>
            <p className="truncate font-mono text-xs text-muted-foreground">{p.path}</p>
          </div>
          <p className="hidden font-mono text-xs text-muted-foreground sm:flex items-center gap-1">
            <Clock className="size-3" />
            {formatDuration(p.avgDurationSec)}
          </p>
          <p className="hidden font-mono text-xs text-muted-foreground md:flex items-center gap-1">
            <MousePointerClick className="size-3" />
            {f.percent(p.bounceRate, 0)}
          </p>
          <p className="w-16 text-right font-mono text-xs tabular-nums">
            {f.number(p.views)}
          </p>
        </div>
      ))}
    </div>
  );
}

