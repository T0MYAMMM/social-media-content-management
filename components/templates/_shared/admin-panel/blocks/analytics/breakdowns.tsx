"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { CTA_IDS, DEVICES, OTHER_REFERRER, changePct } from "@/convex/lib/siteAnalytics";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";
import { TONES } from "../../ui/tones";
import type { SiteReport } from "./types";

/** Signed change with an arrow, so the direction never relies on colour. */
function Change({ change, current }: { change: number | null; current: number }) {
  const { t, f } = useI18n();
  if (change === null) {
    return <span className="text-muted-foreground">{current > 0 ? t.adminBlocks.analytics.new : f.number(0)}</span>;
  }
  const Icon = change > 0 ? ArrowUpRight : change < 0 ? ArrowDownRight : ArrowRight;
  return (
    <span
      className={cn(
        "inline-flex items-center justify-end gap-0.5 font-medium",
        change > 0 ? TONES.success.text : change < 0 ? TONES.danger.text : "text-muted-foreground",
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {f.number(change / 100, {
        style: "percent",
        signDisplay: "exceptZero",
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })}
    </span>
  );
}

function SectionCard({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="gap-0 py-0">
      <h2 id={id} className="border-b px-5 py-3 text-sm font-semibold">
        {title}
      </h2>
      <div className="flex-1">{children}</div>
      {note ? <p className="border-t px-5 py-3 text-xs text-muted-foreground">{note}</p> : null}
    </Card>
  );
}

export function TopPages({ report }: { report: SiteReport }) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.analytics;
  return (
    <SectionCard id="site-pages" title={c.topPages.title}>
      {report.topPages.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground">{c.topPages.empty}</p>
      ) : (
        <Table aria-labelledby="site-pages">
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">{c.topPages.page}</TableHead>
              <TableHead className="text-right">{c.topPages.views}</TableHead>
              <TableHead className="pr-5 text-right">{c.change}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.topPages.map((p) => (
              <TableRow key={p.path}>
                <TableCell className="pl-5 whitespace-normal">
                  <code className="font-mono text-xs break-all">{p.path}</code>
                </TableCell>
                <TableCell className="text-right tabular-nums">{f.number(p.views)}</TableCell>
                <TableCell className="pr-5 text-right tabular-nums">
                  <Change change={p.change} current={p.views} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </SectionCard>
  );
}

const DIRECT = "__direct";

export function TopReferrers({ report }: { report: SiteReport }) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.analytics.referrers;
  const rows = [
    ...report.topReferrers.map((r) => ({ key: r.host, sessions: r.sessions, change: r.change })),
    {
      key: DIRECT,
      sessions: report.direct.sessions,
      change: changePct(report.direct.sessions, report.direct.previousSessions),
    },
  ]
    .filter((r) => r.sessions > 0)
    .sort((a, b) => b.sessions - a.sessions);
  const label = (key: string) => (key === DIRECT ? c.direct : key === OTHER_REFERRER ? c.other : key);

  return (
    <SectionCard id="site-referrers" title={c.title} note={c.note}>
      <Table aria-labelledby="site-referrers">
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">{c.source}</TableHead>
            <TableHead className="text-right">{c.sessions}</TableHead>
            <TableHead className="pr-5 text-right">{t.adminBlocks.analytics.change}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.key}>
              <TableCell
                className={cn(
                  "pl-5 whitespace-normal break-words",
                  (r.key === DIRECT || r.key === OTHER_REFERRER) && "text-muted-foreground",
                )}
              >
                {label(r.key)}
              </TableCell>
              <TableCell className="text-right tabular-nums">{f.number(r.sessions)}</TableCell>
              <TableCell className="pr-5 text-right tabular-nums">
                <Change change={r.change} current={r.sessions} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SectionCard>
  );
}

/** Labelled single-hue bars: each row carries its own name and numbers. */
function SplitBars({ items, share }: { items: { key: string; label: string; value: number }[]; share: string }) {
  const { f } = useI18n();
  const total = items.reduce((n, i) => n + i.value, 0);
  return (
    <ul className="space-y-4 px-5 py-4">
      {items.map((i) => {
        const part = total ? i.value / total : 0;
        return (
          <li key={i.key} className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
              <span className="font-medium">{i.label}</span>
              <span className="text-muted-foreground tabular-nums">
                <span className="font-semibold text-foreground">{f.number(i.value)}</span>
                {" · "}
                {fmt(share, { percent: f.percent(part, 0) })}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
              <div className="h-full rounded-full bg-chart-2" style={{ width: `${part * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function DeviceSplit({ report }: { report: SiteReport }) {
  const c = useI18n().t.adminBlocks.analytics;
  const items = DEVICES.map((d) => ({ key: d, label: c.devices.names[d], value: report.devices[d] })).sort(
    (a, b) => b.value - a.value,
  );
  return (
    <SectionCard id="site-devices" title={c.devices.title} note={c.devices.note}>
      <SplitBars items={items} share={c.share} />
    </SectionCard>
  );
}

export function CtaClicks({ report }: { report: SiteReport }) {
  const c = useI18n().t.adminBlocks.analytics;
  const names: Record<string, string> = c.ctas.names;
  const clicks = new Map(report.ctas.map((x) => [x.id, x.clicks]));
  // Every known button, so a button nobody clicked still shows as 0.
  const ids = [...new Set<string>([...CTA_IDS, ...clicks.keys()])];
  const items = ids
    .map((id) => ({ key: id, label: names[id] ?? id, value: clicks.get(id) ?? 0 }))
    .sort((a, b) => b.value - a.value);
  return (
    <SectionCard id="site-ctas" title={c.ctas.title}>
      {report.totals.ctaClicks === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground">{c.ctas.empty}</p>
      ) : (
        <SplitBars items={items} share={c.shareClicks} />
      )}
    </SectionCard>
  );
}
