"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** A change against an earlier period, shown as a coloured pill under the number. */
export type StatTrend = {
  /** Signed, already formatted change, e.g. "+9.6%". */
  text: string;
  direction: "up" | "down" | "flat";
  /** Whether the change is good news. A falling bounce rate is "good". */
  sentiment: "good" | "bad" | "neutral";
};

const TREND_TONE: Record<StatTrend["sentiment"], string> = {
  good: "bg-success-tint text-success-ink",
  bad: "bg-danger-tint text-danger-ink",
  neutral: "bg-surface-2 text-muted-foreground",
};

const TREND_ICON = { up: ArrowUpRight, down: ArrowDownRight, flat: ArrowRight } as const;

/**
 * The KPI tile used across the console (Pulse, Pipeline, Audience analytics).
 * Label with an icon chip, the number in the display face, then an optional
 * trend pill (green when good, red when bad) and a short hint.
 * With `href` the whole tile is a link.
 */
export function StatCard({
  icon: Icon,
  iconClassName,
  label,
  value,
  trend,
  hint,
  href,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  /** Icon colour. Defaults to the accent ink; pass a stage mark to tie a tile to a stage. */
  iconClassName?: string;
  label: string;
  value: string | number;
  trend?: StatTrend;
  hint?: string;
  href?: string;
}) {
  const TrendIcon = trend ? TREND_ICON[trend.direction] : null;
  const inner = (
    <>
      <div className="flex items-center gap-2.5">
        {Icon && (
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-surface-2">
            <Icon className={cn("size-4", iconClassName ?? "text-accent-ink")} aria-hidden />
          </span>
        )}
        <span className="min-w-0 text-sm font-semibold">{label}</span>
      </div>
      {/* Big numbers use the display face (DESIGN.md typography). */}
      <p className="mt-3 font-display text-3xl font-bold tracking-tight tabular-nums">{value}</p>
      {(trend || hint) && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {trend && TrendIcon && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full py-0.5 pr-2 pl-1 font-semibold tabular-nums",
                TREND_TONE[trend.sentiment],
              )}
            >
              <TrendIcon className="size-3.5" aria-hidden />
              {trend.text}
            </span>
          )}
          {hint && <span className="text-muted-foreground">{hint}</span>}
        </p>
      )}
    </>
  );
  const frame = "block rounded-lg border border-border bg-card p-4";
  if (href) {
    return (
      <Link href={href} className={cn(frame, "transition hover:border-line-strong hover:bg-accent")}>
        {inner}
      </Link>
    );
  }
  return <div className={frame}>{inner}</div>;
}
