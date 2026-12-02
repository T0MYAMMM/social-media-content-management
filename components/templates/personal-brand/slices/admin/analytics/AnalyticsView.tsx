"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Eye, Heart, Users } from "lucide-react";

import {
  useAccounts,
  useSnapshots,
  useMetrics,
  useStore,
} from "@/components/templates/personal-brand/shared/store";
import type { AnalyticsSnapshot, PostMetric } from "@/components/templates/personal-brand/shared/types";
import { StatCard, type StatTrend } from "@/components/templates/_shared/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageTitle } from "@/components/shared/page-title";
import { Skeleton } from "@/components/ui/skeleton";
import type { Formatter } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { imageSrc } from "@/lib/initials";

const ALL = "all";

/** YYYYMMDD number → Date. */
function ymdToDate(ymd: number): Date {
  const y = Math.floor(ymd / 10000);
  const m = Math.floor((ymd % 10000) / 100) - 1;
  const d = ymd % 100;
  return new Date(y, m, d);
}

/** YYYYMMDD → short label like "Jun 3" / "3 Jun" in the active locale. */
const ymdToLabel = (ymd: number, f: Formatter): string =>
  f.date(ymdToDate(ymd), { month: "short", day: "numeric" });

type Row = {
  label: string;
  date: number;
  followers: number;
  reach: number;
  impressions: number;
  engagement: number; // percent
  profileViews: number;
};

/** Aggregate snapshots across accounts by date (sum followers/reach/impr/views, avg engagement). */
function aggregateByDate(snaps: AnalyticsSnapshot[], f: Formatter): Row[] {
  const byDate = new Map<number, { rows: AnalyticsSnapshot[] }>();
  for (const s of snaps) {
    const bucket = byDate.get(s.date) ?? { rows: [] };
    bucket.rows.push(s);
    byDate.set(s.date, bucket);
  }
  return [...byDate.entries()]
    .map(([date, { rows }]) => ({
      date,
      label: ymdToLabel(date, f),
      followers: rows.reduce((a, r) => a + r.followers, 0),
      reach: rows.reduce((a, r) => a + r.reach, 0),
      impressions: rows.reduce((a, r) => a + r.impressions, 0),
      engagement: rows.reduce((a, r) => a + r.engagement, 0) / rows.length / 1000,
      profileViews: rows.reduce((a, r) => a + r.profileViews, 0),
    }))
    .sort((a, b) => a.date - b.date);
}

function toRows(snaps: AnalyticsSnapshot[], f: Formatter): Row[] {
  return snaps
    .map((s) => ({
      date: s.date,
      label: ymdToLabel(s.date, f),
      followers: s.followers,
      reach: s.reach,
      impressions: s.impressions,
      engagement: s.engagement / 1000,
      profileViews: s.profileViews,
    }))
    .sort((a, b) => a.date - b.date);
}

function delta(rows: Row[], key: keyof Row): number | null {
  if (rows.length < 2) return null;
  const latest = rows[rows.length - 1][key] as number;
  const idx = Math.max(0, rows.length - 31);
  const past = rows[idx][key] as number;
  if (!past) return null;
  return ((latest - past) / past) * 100;
}

const engScore = (m: PostMetric) => m.likes + m.comments + m.shares + m.saves;

export function AnalyticsView() {
  const { ready } = useStore();
  const accounts = useAccounts();
  const snapshots = useSnapshots();
  const metrics = useMetrics();

  const [account, setAccount] = React.useState<string>(ALL);
  const { t, f } = useI18n();
  const a = t.analytics;
  const fmt = f.compact;

  const rows = React.useMemo(() => {
    const scoped = account === ALL ? snapshots : snapshots.filter((s) => s.accountId === account);
    return account === ALL ? aggregateByDate(scoped, f) : toRows(scoped, f);
  }, [snapshots, account, f]);

  const latest = rows.length ? rows[rows.length - 1] : null;

  const topContent = React.useMemo(() => {
    const scopedPlatforms =
      account === ALL
        ? null
        : new Set(accounts.filter((a) => a.id === account).map((a) => a.platform));
    return [...metrics]
      .filter((m) => (scopedPlatforms ? scopedPlatforms.has(m.platform) : true))
      .sort((a, b) => engScore(b) - engScore(a))
      .slice(0, 6);
  }, [metrics, account, accounts]);

  if (!ready) return <AnalyticsSkeleton />;

  return (
    <div className="reveal space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <PageTitle>{a.title}</PageTitle>
          <p className="mt-1 text-sm text-muted-foreground">{a.intro}</p>
        </div>
        <Tabs value={account} onValueChange={setAccount}>
          <TabsList aria-label={a.accountsLabel}>
            <TabsTrigger value={ALL}>{a.all}</TabsTrigger>
            {accounts.map((a) => (
              <TabsTrigger key={a.id} value={a.id}>
                @{a.handle}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* Stat row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DeltaStat
          icon={Users}
          label={a.followers}
          value={latest ? fmt(latest.followers) : a.noData}
          delta={delta(rows, "followers")}
        />
        <DeltaStat
          icon={BarChart3}
          label={a.reach}
          value={latest ? fmt(latest.reach) : a.noData}
          delta={delta(rows, "reach")}
        />
        <DeltaStat
          icon={Heart}
          label={a.engagementRate}
          value={latest ? f.percent(latest.engagement / 100) : a.noData}
          delta={delta(rows, "engagement")}
        />
        <DeltaStat
          icon={Eye}
          label={a.profileViews}
          value={latest ? fmt(latest.profileViews) : a.noData}
          delta={delta(rows, "profileViews")}
        />
      </div>

      {/* Charts */}
      {rows.length === 0 ? (
        <EmptyCard message={a.noSnapshots} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title={a.followersGrowth} className="lg:col-span-2">
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={rows} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="fillFollowers" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <ChartAxes />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="followers"
                  name={a.followers}
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  fill="url(#fillFollowers)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title={a.reachImpressions}>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={rows} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <ChartAxes />
                <Tooltip content={<ChartTooltip />} />
                <Line
                  type="monotone"
                  dataKey="reach"
                  name={a.reach}
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="impressions"
                  name={a.impressions}
                  stroke="var(--chart-2)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title={a.engagementRate}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={rows} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <ChartAxes />
                <Tooltip content={<ChartTooltip suffix="%" />} cursor={{ fill: "var(--accent)" }} />
                <Bar dataKey="engagement" name={a.engagement} fill="var(--chart-1)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      )}

      {/* Top content */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">{a.topContent}</h2>
        {topContent.length === 0 ? (
          <EmptyCard message={a.noMetrics} />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border/60 bg-card">
            {topContent.map((m, i) => (
              <div
                key={m.id}
                className="flex items-center gap-3 border-border/60 p-3 transition hover:bg-accent/40 [&:not(:last-child)]:border-b"
              >
                <span className="w-4 text-sm font-medium text-muted-foreground">{i + 1}</span>
                {imageSrc(m.thumbUrl) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageSrc(m.thumbUrl)}
                    alt=""
                    className="size-11 shrink-0 rounded-md object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span aria-hidden className="size-11 shrink-0 rounded-md bg-muted" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{m.caption || a.untitledPost}</p>
                  <Badge variant="outline" className="mt-1 text-xs">
                    {m.platform === "instagram" ? "Instagram" : "Threads"}
                  </Badge>
                </div>
                <div className="hidden gap-4 text-xs text-muted-foreground sm:flex">
                  <Metric label={a.likes} value={m.likes} />
                  <Metric label={a.comments} value={m.comments} />
                  <Metric label={a.shares} value={m.shares} />
                  <Metric label={a.saves} value={m.saves} />
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-accent-ink">{fmt(engScore(m))}</p>
                  <p className="text-xs text-muted-foreground">{a.engagementLower}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ChartAxes() {
  const fmt = useI18n().f.compact;
  return (
    <>
      <XAxis
        dataKey="label"
        tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
        tickLine={false}
        axisLine={false}
        minTickGap={24}
        tickMargin={8}
        // Keeps the first and last date labels clear of the card's rounded corners.
        padding={{ left: 12, right: 12 }}
      />
      <YAxis
        tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
        tickLine={false}
        axisLine={false}
        width={44}
        tickFormatter={(v: number) => fmt(v)}
      />
    </>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  suffix = "",
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
  suffix?: string;
}) {
  const { f } = useI18n();
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-border/60 bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-popover-foreground">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="flex items-center gap-2 text-muted-foreground">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          {p.name}:{" "}
          <span className="font-medium text-popover-foreground">
            {suffix === "%" ? f.percent((p.value ?? 0) / 100) : `${f.compact(p.value ?? 0)}${suffix}`}
          </span>
        </p>
      ))}
    </div>
  );
}

function ChartCard({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-lg border border-border/60 bg-card p-4 ${className ?? ""}`}>
      <p className="mb-3 text-sm font-medium">{title}</p>
      {children}
    </div>
  );
}

function DeltaStat({
  icon,
  label,
  value,
  delta,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  delta: number | null;
}) {
  const { t, f } = useI18n();
  // Every audience metric here is better when it grows.
  const trend: StatTrend | undefined =
    delta === null
      ? undefined
      : {
          text: f.number(delta / 100, {
            style: "percent",
            signDisplay: "exceptZero",
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          }),
          direction: delta > 0 ? "up" : delta < 0 ? "down" : "flat",
          sentiment: delta > 0 ? "good" : delta < 0 ? "bad" : "neutral",
        };
  return (
    <StatCard
      icon={icon}
      label={label}
      value={value}
      trend={trend}
      hint={trend ? t.analytics.vsMonthAgo : undefined}
    />
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  const fmt = useI18n().f.compact;
  return (
    <div className="text-center">
      <p className="font-medium text-foreground">{fmt(value)}</p>
      <p className="text-xs">{label}</p>
    </div>
  );
}

function EmptyCard({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center rounded-lg border border-dashed border-border/60 bg-card/50 py-12 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-40" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-64 w-full rounded-lg" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-56 w-full rounded-lg" />
        <Skeleton className="h-56 w-full rounded-lg" />
      </div>
    </div>
  );
}
