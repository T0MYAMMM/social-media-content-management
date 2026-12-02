"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import { CalendarClock } from "lucide-react";

import { api } from "@/convex/_generated/api";
import { eventTs, type CalendarStatus } from "@/convex/lib/contentViews";
import { PAGE_SCAN_CAP } from "@/convex/lib/paging";
import { withId } from "@/components/templates/personal-brand/shared/store";
import type { ContentItem, Platform } from "@/components/templates/personal-brand/shared/types";
import { NumberedPagination } from "@/components/shared/numbered-pagination";
import { useKeepPageInRange, useLastResult } from "@/hooks/use-list-params";
import { groupByDay, monthRange } from "@/lib/calendar";
import { PAGE_SIZES, type ParamPatch } from "@/lib/list-params";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { platformMeta } from "../pipeline/shared";
import { StatusChip } from "../pipeline/StatusChip";

/**
 * The Agenda: the month's items earliest first, grouped by day, one numbered
 * page at a time (page and size live in the URL like the other paged lists).
 */
export function CalendarAgenda({
  viewDate,
  monthTitle,
  platform,
  status,
  page,
  pageSize,
  set,
}: {
  viewDate: Date;
  monthTitle: string;
  platform?: Platform;
  status?: Exclude<CalendarStatus, "all">;
  page: number;
  pageSize: number;
  set: (patch: ParamPatch) => void;
}) {
  const { t, f } = useI18n();
  const c = t.calendar;
  const listRef = React.useRef<HTMLDivElement>(null);
  const result = useQuery(api.contentViews.agenda, { ...monthRange(viewDate), platform, status, page, pageSize });
  const shown = useLastResult(result);
  useKeepPageInRange(page, result, set);

  const groups = React.useMemo(
    () => groupByDay(withId<ContentItem>(shown?.items), (it) => eventTs(it) ?? 0),
    [shown],
  );

  const goToPage = (next: number) => {
    set({ page: next });
    listRef.current?.scrollIntoView({ block: "start" });
  };

  if (shown === undefined) {
    return (
      <div className="space-y-3" aria-label={t.common.loading}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    );
  }

  if (shown.total === 0) {
    return (
      <div className="grid place-items-center rounded-xl border border-dashed border-border/60 bg-muted/30 px-6 py-16 text-center">
        <CalendarClock className="mb-3 size-8 text-muted-foreground" aria-hidden />
        <p className="text-sm font-medium">{fmt(c.agendaEmptyTitle, { month: monthTitle })}</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{c.agendaEmptyBody}</p>
      </div>
    );
  }

  return (
    <div ref={listRef} className="scroll-mt-24 space-y-6">
      {groups.map((g) => (
        <section key={g.key} className="space-y-2">
          <h3 className="text-sm font-semibold">
            {f.date(g.ts, { weekday: "long", day: "numeric", month: "long" })}
          </h3>
          <ol className="space-y-2">
            {g.rows.map((it) => (
              <li key={it.id}>
                <AgendaRow item={it} />
              </li>
            ))}
          </ol>
        </section>
      ))}

      <div className="space-y-3">
        {shown.capped && (
          <p className="text-xs text-muted-foreground">{fmt(t.pagination.capped, { count: f.number(PAGE_SCAN_CAP) })}</p>
        )}
        <NumberedPagination
          page={shown.page}
          totalPages={shown.totalPages}
          total={shown.total}
          pageSize={shown.pageSize}
          onPageChange={goToPage}
          onPageSizeChange={(size) => set({ size })}
          pageSizeOptions={PAGE_SIZES}
        />
      </div>
    </div>
  );
}

function AgendaRow({ item: it }: { item: ContentItem }) {
  const { t, f } = useI18n();
  const ts = eventTs(it);
  const { icon: PlatformIcon, label: platformLabel } = platformMeta(it.platform);
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-card p-3 sm:gap-4">
      <span className="w-16 shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
        {ts !== null ? f.time(ts) : ""}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{it.title}</p>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          <PlatformIcon className="size-3 shrink-0" aria-hidden />
          {platformLabel}
          <span aria-hidden>·</span>
          <span>{t.formats[it.format]}</span>
        </p>
      </div>
      <StatusChip stage={it.stage} size="sm" />
    </div>
  );
}
