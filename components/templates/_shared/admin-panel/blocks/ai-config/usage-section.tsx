"use client";

import type { FunctionReturnType } from "convex/server";
import { CalendarDays, Coins, MessageSquare } from "lucide-react";
import type { api } from "@/convex/_generated/api";
import { USAGE_BUCKETS, type UsagePeriod } from "@/convex/lib/aiStatus";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatCard } from "@/components/templates/_shared/ui/stat-card";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";

type Usage = FunctionReturnType<typeof api.aiConfig.usage>;

const requests = (p: UsagePeriod) => USAGE_BUCKETS.reduce((n, b) => n + p[b].requests, 0);
const tokensIn = (p: UsagePeriod) => USAGE_BUCKETS.reduce((n, b) => n + p[b].inputTokens, 0);
const tokensOut = (p: UsagePeriod) => USAGE_BUCKETS.reduce((n, b) => n + p[b].outputTokens, 0);

/** Requests and tokens today and this month, per member, and the rate limits. */
export function UsageSection({ usage }: { usage: Usage | undefined }) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.aiConfig.usage;
  // "2026-12-02" is a UTC day; format it as that day, not the local one.
  const day = (iso: string) => f.date(Date.parse(`${iso}T12:00:00Z`), { day: "numeric", month: "short" });
  const byKind = (p: UsagePeriod) =>
    fmt(c.byKind, {
      chat: f.number(p.chat.requests),
      generate: f.number(p.generate.requests),
      reindex: f.number(p.reindex.requests),
    });

  return (
    <section aria-labelledby="ai-usage" className="space-y-4">
      <div className="max-w-2xl space-y-1">
        <h2 id="ai-usage" className="text-lg font-semibold">
          {c.title}
        </h2>
        <p className="text-sm text-muted-foreground">
          {usage ? fmt(c.intro, { today: day(usage.today), month: day(usage.monthStart) }) : t.common.loading}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3" aria-busy={usage === undefined}>
        <StatCard
          icon={MessageSquare}
          iconClassName="text-stage-scheduled-mark"
          label={c.requestsToday}
          value={usage ? f.number(requests(usage.totals.today)) : "…"}
          hint={usage ? byKind(usage.totals.today) : undefined}
        />
        <StatCard
          icon={CalendarDays}
          iconClassName="text-stage-published-mark"
          label={c.requestsMonth}
          value={usage ? f.number(requests(usage.totals.month)) : "…"}
          hint={usage ? byKind(usage.totals.month) : undefined}
        />
        <StatCard
          icon={Coins}
          iconClassName="text-stage-production-mark"
          label={c.tokensMonth}
          value={usage ? f.compact(tokensIn(usage.totals.month) + tokensOut(usage.totals.month)) : "…"}
          hint={
            usage
              ? fmt(c.tokensSplit, {
                  input: f.compact(tokensIn(usage.totals.month)),
                  output: f.compact(tokensOut(usage.totals.month)),
                })
              : undefined
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="gap-0 py-0">
          <h3 className="border-b px-5 py-3 text-sm font-semibold">{c.perMember}</h3>
          {usage && usage.perUser.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">{c.empty}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">{c.member}</TableHead>
                  <TableHead className="text-right">{c.today}</TableHead>
                  {USAGE_BUCKETS.map((b) => (
                    <TableHead key={b} className="text-right">
                      {c.buckets[b]}
                    </TableHead>
                  ))}
                  <TableHead className="pr-5 text-right">{c.tokens}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(usage?.perUser ?? []).map((u) => (
                  <TableRow key={u.userId}>
                    <TableCell className="max-w-56 pl-5 font-medium whitespace-normal break-words">
                      {u.name ?? (u.removed ? c.removedMember : c.unknownMember)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{f.number(requests(u.today))}</TableCell>
                    {USAGE_BUCKETS.map((b) => (
                      <TableCell key={b} className="text-right tabular-nums">
                        {f.number(u.month[b].requests)}
                      </TableCell>
                    ))}
                    <TableCell className="pr-5 text-right tabular-nums">
                      {f.compact(tokensIn(u.month) + tokensOut(u.month))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <p className="border-t px-5 py-3 text-xs text-muted-foreground">{c.tableNote}</p>
        </Card>

        <Card className="gap-0 py-0">
          <h3 className="border-b px-5 py-3 text-sm font-semibold">{c.limits}</h3>
          <div className="space-y-4 px-5 py-4">
            <p className="text-sm text-muted-foreground">{c.limitsIntro}</p>
            {usage ? (
              <dl className="space-y-3">
                {USAGE_BUCKETS.filter((b) => usage.limits[b]).map((b) => (
                  <div key={b} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <dt className="text-sm font-medium">{c.buckets[b]}</dt>
                    <dd className="text-sm text-muted-foreground tabular-nums">
                      {usage.limits[b]
                        .map((w) =>
                          w.windowSeconds === 60
                            ? fmt(c.perMinute, { count: f.number(w.max) })
                            : w.windowSeconds === 3600
                              ? fmt(c.perHour, { count: f.number(w.max) })
                              : fmt(c.perWindow, { count: f.number(w.max), seconds: f.number(w.windowSeconds) }),
                        )
                        .join(", ")}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        </Card>
      </div>
    </section>
  );
}
