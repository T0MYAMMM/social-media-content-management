"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { ExternalLink, Eye, Layers, LineChart, Loader2, MousePointerClick, Users } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { RANGES, type RangeDays } from "@/convex/lib/siteAnalytics";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatCard, type StatTrend } from "@/components/templates/_shared/ui/stat-card";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { BlockHeader } from "../../ui/block-header";
import { CtaClicks, DeviceSplit, TopPages, TopReferrers } from "./breakdowns";
import { TrafficChart } from "./traffic-chart";
import type { SiteReport } from "./types";

const DEFAULT_DAYS: RangeDays = 30;

function readDays(raw: string | null): RangeDays {
  const n = Number(raw);
  return (RANGES as readonly number[]).includes(n) ? (n as RangeDays) : DEFAULT_DAYS;
}

/**
 * Admin Panel > Analytics: traffic on the public marketing site from
 * `siteAnalytics:overview`, compared with the period just before. The range
 * lives in the URL (`?days=7|30|90`) so a view can be shared.
 */
export function SiteAnalyticsView() {
  const { t, f } = useI18n();
  const c = t.adminBlocks.analytics;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const days = readDays(params.get("days"));
  const result = useQuery(api.siteAnalytics.overview, { days });

  // Keep the last report on screen while another range loads.
  const [shown, setShown] = React.useState(result);
  if (result !== undefined && result !== shown) setShown(result);
  const loading = result === undefined;

  const setDays = (value: string) => {
    const next = new URLSearchParams(params.toString());
    if (Number(value) === DEFAULT_DAYS) next.delete("days");
    else next.set("days", value);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const day = (iso: string) =>
    f.date(Date.parse(`${iso}T00:00:00Z`), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  return (
    <div className="reveal space-y-6 p-6">
      <BlockHeader
        title={c.title}
        meta={c.intro}
        actions={
          <Tabs value={String(days)} onValueChange={setDays}>
            <TabsList aria-label={c.range} className="group-data-[orientation=horizontal]/tabs:h-[50px]">
              {RANGES.map((r) => (
                <TabsTrigger key={r} value={String(r)} className="min-w-11 flex-none px-3">
                  {fmt(c.rangeOption, { count: r })}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        }
      />

      {shown === undefined ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t.common.loading}
        </p>
      ) : (
        <div className="space-y-6" aria-busy={loading}>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {fmt(c.period, { from: day(shown.from), to: day(shown.to), count: shown.days })}
            {loading ? <Loader2 className="size-4 animate-spin" aria-label={t.common.loading} /> : null}
          </p>
          {shown.totals.views === 0 && shown.totals.ctaClicks === 0 ? (
            <NoVisits report={shown} />
          ) : (
            <Report report={shown} />
          )}
        </div>
      )}
    </div>
  );
}

function Report({ report }: { report: SiteReport }) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.analytics;

  const trend = (change: number | null): StatTrend | undefined =>
    change === null
      ? undefined
      : {
          text: f.number(change / 100, {
            style: "percent",
            signDisplay: "exceptZero",
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          }),
          direction: change > 0 ? "up" : change < 0 ? "down" : "flat",
          // More visits, sessions, depth and clicks are all good news here.
          sentiment: change > 0 ? "good" : change < 0 ? "bad" : "neutral",
        };
  const hint = (change: number | null) =>
    fmt(change === null ? c.noPrevious : c.vsPrevious, { count: report.days });

  return (
    <>
      {report.truncated ? (
        <Alert>
          <AlertDescription>{c.truncated}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Eye}
          iconClassName="text-stage-scheduled-mark"
          label={c.kpis.views}
          value={f.number(report.totals.views)}
          trend={trend(report.change.views)}
          hint={hint(report.change.views)}
        />
        <StatCard
          icon={Users}
          iconClassName="text-stage-published-mark"
          label={c.kpis.sessions}
          value={f.number(report.totals.sessions)}
          trend={trend(report.change.sessions)}
          hint={hint(report.change.sessions)}
        />
        <StatCard
          icon={Layers}
          iconClassName="text-stage-production-mark"
          label={c.kpis.viewsPerSession}
          value={f.number(report.totals.viewsPerSession, { maximumFractionDigits: 2 })}
          trend={trend(report.change.viewsPerSession)}
          hint={hint(report.change.viewsPerSession)}
        />
        <StatCard
          icon={MousePointerClick}
          iconClassName="text-stage-ideation-mark"
          label={c.kpis.ctaClicks}
          value={f.number(report.totals.ctaClicks)}
          trend={trend(report.change.ctaClicks)}
          hint={hint(report.change.ctaClicks)}
        />
      </div>

      <TrafficChart report={report} />

      <div className="grid gap-4 lg:grid-cols-2">
        <TopPages report={report} />
        <TopReferrers report={report} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DeviceSplit report={report} />
        <CtaClicks report={report} />
      </div>
    </>
  );
}

function NoVisits({ report }: { report: SiteReport }) {
  const c = useI18n().t.adminBlocks.analytics.empty;
  const longest = report.days === RANGES[RANGES.length - 1];
  const never = longest && report.previous.views === 0;
  return (
    <Empty className="border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <LineChart aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{never ? c.title : fmt(c.periodTitle, { count: report.days })}</EmptyTitle>
        <EmptyDescription>{longest ? c.body : c.periodBody}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline">
          <Link href="/" target="_blank" rel="noopener">
            <ExternalLink aria-hidden />
            {c.open}
          </Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
