"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { openIdeas } from "@/lib/idea-counts";
import { usableBrandName } from "@/lib/brand";
import {
  ArrowRight,
  CalendarClock,
  Inbox,
  Lightbulb,
  PenLine,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";

import {
  useAccounts,
  useMetrics,
  useStore,
  useBrand,
  withId,
} from "@/components/templates/personal-brand/shared/store";
import type { ContentItem, PostMetric } from "@/components/templates/personal-brand/shared/types";
import { StatCard } from "@/components/templates/_shared/ui/stat-card";
import { EmptyState } from "@/components/templates/_shared/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { StatusChip } from "../pipeline/StatusChip";
import { platformMeta, stageFill, stageMark } from "../pipeline/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { useNow } from "@/hooks/use-now";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { imageSrc, initials } from "@/lib/initials";
import { useLastResult } from "@/hooks/use-list-params";
import { PageTitle } from "@/components/shared/page-title";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { SETTINGS_SOCIAL } from "@/components/settings/settings-nav";
import { useCan, useCanEdit } from "@/hooks/use-me";

const engScore = (m: PostMetric) => m.likes + m.comments + m.shares + m.saves;

export function PulseView() {
  const { ready } = useStore();
  const ideaCounts = useQuery(api.ideas.counts);
  // The Inbox is paged, so the unread count and newest unread come from their own query.
  const unreadSummary = useQuery(api.interactions.unreadSummary);
  const accounts = useAccounts();
  const metrics = useMetrics();
  const brand = useBrand();
  const canEdit = useCanEdit();
  // Connecting an account is an admin job (Settings, Social accounts).
  const canManage = !!useCan("manageWorkspace");

  const { t, f } = useI18n();
  const p = t.pulse;
  const e = t.emptyStates.pulse;
  const brandName = usableBrandName(brand?.brandName);
  const today = React.useMemo(
    () => f.date(new Date(), { weekday: "long", month: "long", day: "numeric" }),
    [f],
  );

  // Content is not loaded in full, so the counts and the queue come from the server.
  // `now` is rounded to the minute so the subscription changes once a minute at most.
  const now = useNow(60_000);
  // The last result stays on screen while the next minute's loads.
  const content = useLastResult(useQuery(api.contentViews.pulse, { now: Math.floor(now / 60_000) * 60_000 }));
  const countText = (c: { count: number; capped: boolean } | undefined) =>
    c ? `${f.number(c.count)}${c.capped ? "+" : ""}` : "…";
  const totalFollowers = accounts.reduce((a, acc) => a + acc.followers, 0);

  const upNext = React.useMemo(() => withId<ContentItem>(content?.upNext), [content]);

  const needsIdeas = ideaCounts ? openIdeas(ideaCounts) : undefined;
  const recentUnread = unreadSummary?.recent ?? [];

  const topMovers = React.useMemo(
    () => [...metrics].sort((a, b) => engScore(b) - engScore(a)).slice(0, 3),
    [metrics],
  );

  if (!ready || unreadSummary === undefined || needsIdeas === undefined || content === undefined) {
    return <PulseSkeleton />;
  }

  return (
    <div className="reveal space-y-6">
      {/* Greeting */}
      <div>
        <PageTitle>
          {p.greeting}
          {brandName && (
            <>
              {" · "}
              <span className="text-brand">{brandName}</span>
            </>
          )}
        </PageTitle>
        <p className="mt-1 text-sm text-muted-foreground">{today}</p>
      </div>

      {/* Stat row */}
      <div data-tour="pulse.stats" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {/* Tiles that count a stage carry that stage's mark colour; the rest use the accent. */}
        <StatCard
          icon={PenLine}
          iconClassName={stageMark.production}
          label={p.drafts}
          value={countText(content?.drafts)}
          href="/dashboard/admin/pipeline"
        />
        <StatCard
          icon={CalendarClock}
          iconClassName={stageMark.scheduled}
          label={p.scheduledWeek}
          value={countText(content?.scheduledThisWeek)}
          href="/dashboard/admin/calendar"
        />
        <StatCard
          icon={Inbox}
          label={p.unread}
          value={`${f.number(unreadSummary.count)}${unreadSummary.capped ? "+" : ""}`}
          href="/dashboard/admin/inbox"
        />
        <StatCard
          icon={Users}
          label={p.followers}
          value={f.compact(totalFollowers)}
          href="/dashboard/admin/analytics"
        />
      </div>

      {/* minmax(0, 1fr) tracks: a long Top movers title must not widen the column on phones. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Up next */}
        <Panel
          tour="pulse.upnext"
          title={p.upNext}
          icon={CalendarClock}
          href="/dashboard/admin/calendar"
          action={p.calendar}
        >
          {upNext.length === 0 ? (
            <EmptyState
              size="compact"
              title={e.upNext.title}
              description={e.upNext.description}
              cta={{ label: e.upNext.cta, href: "/dashboard/admin/studio" }}
              canAct={canEdit}
              hint={e.upNext.hint}
            />
          ) : (
            // A small set keeps stage-filled cards (DESIGN.md); text uses the stage ink only.
            <ul className="space-y-2">
              {upNext.map((i) => (
                <li key={i.id} className={`rounded-lg px-3.5 py-3 ${stageFill[i.stage]}`}>
                  <div className="flex items-center justify-between gap-2">
                    <StatusChip stage={i.stage} onFill />
                    <span className="truncate text-xs font-semibold">
                      {i.scheduledAt ? f.date(i.scheduledAt) : t.common.unscheduled}
                    </span>
                  </div>
                  <p className="mt-1.5 truncate text-sm font-semibold">{i.title || p.untitled}</p>
                  <p className="text-xs font-medium">
                    {platformMeta(i.platform).label}, <span>{t.formats[i.format]}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Needs attention */}
        <Panel
          tour="pulse.attention"
          title={p.needsAttention}
          icon={Lightbulb}
          href="/dashboard/admin/ideas"
          action={p.ideas}
        >
          <div className="space-y-3">
            <Link
              href="/dashboard/admin/ideas"
              className="flex items-center justify-between rounded-md border border-border/60 bg-card px-3 py-2 transition hover:bg-accent/40 touch:min-h-11"
            >
              <span className="flex items-center gap-2 text-sm">
                <Lightbulb className="size-4 text-muted-foreground" />
                {p.ideasToDevelop}
              </span>
              <span className="text-sm font-semibold">
                {needsIdeas.capped
                  ? fmt(t.pagination.countCapped, { count: f.number(needsIdeas.count) })
                  : needsIdeas.count}
              </span>
            </Link>
            {recentUnread.length === 0 ? (
              <EmptyState size="compact" title={e.inbox.title} description={e.inbox.description} />
            ) : (
              <ul className="space-y-2">
                {recentUnread.map((it) => (
                  <li
                    key={it._id}
                    className="rounded-md border border-border/60 bg-card px-3 py-2 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{it.author}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{f.relative(it.ts)}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{it.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>

        {/* Top movers */}
        <Panel
          title={p.topMovers}
          icon={TrendingUp}
          href="/dashboard/admin/analytics"
          action={p.analytics}
        >
          {topMovers.length === 0 ? (
            <EmptyState
              size="compact"
              title={e.metrics.title}
              description={e.metrics.description}
              cta={{ label: e.metrics.cta, href: SETTINGS_SOCIAL }}
              canAct={canEdit}
              hint={e.metrics.hint}
            />
          ) : (
            <ul className="space-y-2">
              {topMovers.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  {imageSrc(m.thumbUrl) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imageSrc(m.thumbUrl)}
                      alt=""
                      className="size-10 shrink-0 rounded-md object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span aria-hidden className="size-10 shrink-0 rounded-md bg-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{m.caption || p.untitledPost}</p>
                    <Badge variant="outline" className="mt-0.5 text-xs capitalize">
                      {platformMeta(m.platform).label}
                    </Badge>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold">{f.compact(engScore(m))}</p>
                    <p className="text-xs text-muted-foreground">{p.engagement}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Accounts */}
        <Panel title={p.accounts} icon={Users} href={SETTINGS_SOCIAL} action={canEdit ? p.manage : p.view}>
          {accounts.length === 0 ? (
            <EmptyState
              size="compact"
              title={e.accounts.title}
              description={e.accounts.description}
              cta={{ label: e.accounts.cta, href: SETTINGS_SOCIAL }}
              canAct={canManage}
              hint={e.accounts.hint}
            />
          ) : (
            <ul className="space-y-2">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-center gap-3">
                  <Avatar className="size-9 shrink-0" aria-hidden>
                    {imageSrc(a.avatarUrl) ? <AvatarImage src={imageSrc(a.avatarUrl)} alt="" /> : null}
                    <AvatarFallback className="text-xs">{initials(a.displayName || a.handle)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">@{a.handle}</p>
                    <p className="text-xs text-muted-foreground">{platformMeta(a.platform).label}</p>
                  </div>
                  {a.connected ? (
                    <span className="text-xs text-muted-foreground">{fmt(p.followerCount, { count: f.compact(a.followers) })}</span>
                  ) : !canEdit ? (
                    <span className="text-xs text-muted-foreground">{p.notConnected}</span>
                  ) : (
                    <Link
                      href={SETTINGS_SOCIAL}
                      className="inline-flex items-center text-xs font-medium text-brand hover:underline touch:min-h-11 touch:px-1"
                    >
                      {p.connect}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Ask Copilot (chatting needs an editor role) */}
      {canEdit && (
        <Link
          href="/dashboard/admin/copilot"
          data-tour="pulse.copilot"
          className="group flex items-center gap-4 rounded-lg border border-border/60 bg-card p-5 transition hover:border-brand/40 hover:bg-accent/30"
        >
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
            <Sparkles className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{p.askCopilot}</p>
            <p className="text-sm text-muted-foreground">{p.askCopilotBody}</p>
          </div>
          <ArrowRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-brand" />
        </Link>
      )}
    </div>
  );
}

function Panel({
  tour,
  title,
  icon: Icon,
  href,
  action,
  children,
}: {
  /** `data-tour` anchor for the product tour. */
  tour?: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  href: string;
  action: string;
  children: React.ReactNode;
}) {
  return (
    <section data-tour={tour} className="rounded-lg border border-border/60 bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="size-4 text-muted-foreground" />
          {title}
        </h2>
        <Link
          href={href}
          className="flex items-center gap-1 text-xs text-muted-foreground transition hover:text-brand touch:min-h-11 touch:px-1"
        >
          {action} <ArrowRight className="size-3" />
        </Link>
      </div>
      {children}
    </section>
  );
}

function PulseSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-64" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-lg" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-44 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
