"use client";

import * as React from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useI18n } from "@/lib/i18n/provider";
import type { SiteReport } from "./types";

/**
 * Views and sessions share one axis and one unit (counts), so they sit on one
 * chart. Views are a solid line, sessions a dashed one, so the two never rely
 * on colour alone (the dark chart tokens are close in hue).
 */
const SERIES = [
  { key: "views", color: "var(--chart-2)", dash: undefined },
  { key: "sessions", color: "var(--chart-3)", dash: "5 4" },
] as const;

type Row = SiteReport["series"][number] & { label: string };

export function TrafficChart({ report }: { report: SiteReport }) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.analytics.chart;
  const [asTable, setAsTable] = React.useState(false);
  const day = (iso: string) => f.date(Date.parse(`${iso}T00:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });
  const rows: Row[] = report.series.map((r) => ({ ...r, label: day(r.date) }));
  const names = { views: c.views, sessions: c.sessions };
  const showDots = rows.length <= 31;

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b py-2 pr-2 pl-5">
        <h2 id="site-traffic" className="text-sm font-semibold">
          {c.title}
        </h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {asTable ? null : (
            <ul className="flex items-center gap-4 text-xs text-muted-foreground">
              {SERIES.map((s) => (
                <li key={s.key} className="flex items-center gap-1.5">
                  <LineSwatch color={s.color} dash={s.dash} />
                  {names[s.key]}
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}>
            {asTable ? <BarChart3 aria-hidden /> : <Table2 aria-hidden />}
            {asTable ? c.showChart : c.showTable}
          </Button>
        </div>
      </div>

      {asTable ? (
        <div className="max-h-80 overflow-auto">
          <Table aria-labelledby="site-traffic">
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">{c.date}</TableHead>
                <TableHead className="text-right">{c.views}</TableHead>
                <TableHead className="text-right">{c.sessions}</TableHead>
                <TableHead className="pr-5 text-right">{c.ctaClicks}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...rows].reverse().map((r) => (
                <TableRow key={r.date}>
                  <TableCell className="pl-5">{r.label}</TableCell>
                  <TableCell className="text-right tabular-nums">{f.number(r.views)}</TableCell>
                  <TableCell className="text-right tabular-nums">{f.number(r.sessions)}</TableCell>
                  <TableCell className="pr-5 text-right tabular-nums">{f.number(r.ctaClicks)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div
          role="img"
          aria-label={`${c.title}. ${names.views}: ${f.number(report.totals.views)}. ${names.sessions}: ${f.number(report.totals.sessions)}.`}
          // Inset past the card's 28 px corner radius so the first and last
          // date labels never sit in the rounded corner.
          className="px-4 pt-4 pb-5"
        >
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={rows} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
                minTickGap={24}
                tickMargin={8}
                padding={{ left: 12, right: 12 }}
              />
              <YAxis
                tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
                width={44}
                allowDecimals={false}
                tickFormatter={(v: number) => f.compact(v)}
              />
              <Tooltip content={<TrafficTooltip names={names} />} cursor={{ stroke: "var(--border)" }} />
              {SERIES.map((s) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={names[s.key]}
                  stroke={s.color}
                  strokeWidth={2}
                  strokeDasharray={s.dash}
                  dot={showDots ? { r: 3, fill: s.color, stroke: "var(--card)", strokeWidth: 2 } : false}
                  activeDot={{ r: 5, fill: s.color, stroke: "var(--card)", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

function LineSwatch({ color, dash }: { color: string; dash?: string }) {
  return (
    <svg width="18" height="8" viewBox="0 0 18 8" aria-hidden className="shrink-0">
      <line x1="1" y1="4" x2="17" y2="4" stroke={color} strokeWidth="2" strokeDasharray={dash} strokeLinecap="round" />
    </svg>
  );
}

function TrafficTooltip({
  active,
  payload,
  label,
  names,
}: {
  active?: boolean;
  payload?: Array<{ dataKey?: string | number; value?: number }>;
  label?: string;
  names: Record<"views" | "sessions", string>;
}) {
  const { f } = useI18n();
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-popover-foreground">{label}</p>
      {SERIES.map((s) => {
        const value = payload.find((p) => p.dataKey === s.key)?.value ?? 0;
        return (
          <p key={s.key} className="flex items-center gap-2 text-muted-foreground">
            <LineSwatch color={s.color} dash={s.dash} />
            {names[s.key]}
            <span className="ml-auto pl-3 font-medium text-popover-foreground tabular-nums">{f.number(value)}</span>
          </p>
        );
      })}
    </div>
  );
}
