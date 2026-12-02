"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Info, Loader2, X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AUDIT_SCAN_CAP, type AuditSeverity } from "@/convex/lib/audit";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { NumberedPagination, PAGE_SIZE_OPTIONS } from "@/components/shared/numbered-pagination";
import { BlockHeader } from "@/components/templates/_shared/admin-panel/ui/block-header";
import { actionLabel, auditGroup, isKnownAction, type AuditGroup } from "@/lib/audit-text";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";
import { AUDIT_GRID, AuditRow } from "./audit-row";

const ALL = "all";
const DEFAULT_PAGE_SIZE = 25;
const SEVERITIES: AuditSeverity[] = ["info", "warn", "alert"];
const GROUP_ORDER: AuditGroup[] = ["content", "social", "workspace", "members", "signIn"];

type Filters = { page: number; pageSize: number; action?: string; actor?: string; severity?: AuditSeverity };

function readFilters(params: URLSearchParams): Filters {
  const page = Number(params.get("page"));
  const size = Number(params.get("size"));
  const action = params.get("action") ?? undefined;
  const severity = params.get("severity") ?? undefined;
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: (PAGE_SIZE_OPTIONS as readonly number[]).includes(size) ? size : DEFAULT_PAGE_SIZE,
    action: action && isKnownAction(action) ? action : undefined,
    actor: params.get("actor") ?? undefined,
    severity: SEVERITIES.find((s) => s === severity),
  };
}

/** The workspace audit log: filters and page live in the URL so a view can be shared. */
export function AuditLogView() {
  const { t, f } = useI18n();
  const a = t.audit;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters = readFilters(new URLSearchParams(params.toString()));

  const members = useQuery(api.members.list);
  const actions = useQuery(api.audit.actions);
  // Only query with an actor once it is known to be a member id.
  const actorId = members?.find((m) => m._id === filters.actor)?._id as Id<"users"> | undefined;
  const waitForActor = filters.actor !== undefined && members === undefined;
  const result = useQuery(
    api.audit.list,
    waitForActor
      ? "skip"
      : { page: filters.page, pageSize: filters.pageSize, action: filters.action, actorId, severity: filters.severity },
  );

  // Keep the last page on screen while the next one loads.
  const [shown, setShown] = React.useState(result);
  if (result !== undefined && result !== shown) setShown(result);
  const loading = result === undefined;

  const update = React.useCallback(
    (patch: Partial<Record<"page" | "size" | "action" | "actor" | "severity", string | number | undefined>>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined || value === ALL || (key === "page" && value === 1) || (key === "size" && value === DEFAULT_PAGE_SIZE)) {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  // A filter change can leave the page past the end: go to the last page.
  React.useEffect(() => {
    if (result && result.total > 0 && filters.page > result.totalPages) update({ page: result.totalPages });
  }, [result, filters.page, update]);

  const filtered = !!(filters.action || filters.actor || filters.severity);
  const grouped = React.useMemo(() => {
    const out = new Map<AuditGroup, string[]>();
    for (const name of actions ?? []) {
      const g = auditGroup(name);
      out.set(g, [...(out.get(g) ?? []), name]);
    }
    return GROUP_ORDER.filter((g) => out.has(g)).map((g) => ({ group: g, names: out.get(g) ?? [] }));
  }, [actions]);

  const meta = shown
    ? shown.capped
      ? fmt(a.totalCapped, { count: f.number(AUDIT_SCAN_CAP) })
      : f.plural(shown.total, a.total)
    : a.intro;

  return (
    <div className="reveal space-y-6 p-6">
      <BlockHeader title={a.title} meta={meta} />

      <section aria-label={a.filters} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="space-y-1.5 sm:w-60">
          <Label htmlFor="audit-action">{a.action}</Label>
          <Select value={filters.action ?? ALL} onValueChange={(v) => update({ action: v, page: 1 })}>
            <SelectTrigger id="audit-action" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{a.allActions}</SelectItem>
              {grouped.map(({ group, names }) => (
                <SelectGroup key={group}>
                  <SelectLabel>{a.groups[group]}</SelectLabel>
                  {names.map((name) => (
                    <SelectItem key={name} value={name}>
                      {actionLabel(name, t)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 sm:w-52">
          <Label htmlFor="audit-actor">{a.actor}</Label>
          <Select value={actorId ?? ALL} onValueChange={(v) => update({ actor: v, page: 1 })}>
            <SelectTrigger id="audit-actor" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{a.allPeople}</SelectItem>
              {(members ?? []).map((m) => (
                <SelectItem key={m._id} value={m._id}>
                  {m.name || m.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 sm:w-44">
          <Label htmlFor="audit-severity">{a.severity}</Label>
          <Select value={filters.severity ?? ALL} onValueChange={(v) => update({ severity: v, page: 1 })}>
            <SelectTrigger id="audit-severity" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{a.allSeverities}</SelectItem>
              {SEVERITIES.map((s) => (
                <SelectItem key={s} value={s}>
                  {a.severities[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {filtered ? (
          <Button
            variant="ghost"
            className="self-start sm:self-auto"
            onClick={() => update({ action: undefined, actor: undefined, severity: undefined, page: 1 })}
          >
            <X aria-hidden />
            {a.clearFilters}
          </Button>
        ) : null}
      </section>

      {shown?.capped ? (
        <Alert>
          <Info aria-hidden />
          <AlertDescription>{fmt(a.capped, { count: f.number(AUDIT_SCAN_CAP) })}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="gap-0 py-0" aria-busy={loading}>
        <div
          aria-hidden
          className={cn("hidden gap-x-4 border-b px-5 py-3 text-xs font-medium text-muted-foreground lg:grid", AUDIT_GRID)}
        >
          <span>{a.columns.time}</span>
          <span>{a.columns.actor}</span>
          <span>{a.columns.action}</span>
          <span>{a.columns.target}</span>
          <span />
        </div>
        {shown === undefined ? (
          <p role="status" className="flex items-center gap-2 px-5 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {t.common.loading}
          </p>
        ) : shown.items.length === 0 ? (
          <div className="flex flex-col items-start gap-3 px-5 py-8">
            <p className="text-sm text-muted-foreground">{filtered ? a.emptyFiltered : a.empty}</p>
            {filtered ? (
              <Button
                variant="outline"
                onClick={() => update({ action: undefined, actor: undefined, severity: undefined, page: 1 })}
              >
                {a.clearFilters}
              </Button>
            ) : null}
          </div>
        ) : (
          <ul className={cn("divide-y transition-opacity", loading && "opacity-60")}>
            {shown.items.map((row) => (
              <AuditRow key={row._id} row={row} />
            ))}
          </ul>
        )}
      </Card>

      {shown && shown.total > 0 ? (
        <NumberedPagination
          page={Math.min(filters.page, shown.totalPages)}
          totalPages={shown.totalPages}
          total={shown.total}
          pageSize={filters.pageSize}
          onPageChange={(page) => update({ page })}
          onPageSizeChange={(size) => update({ size, page: 1 })}
        />
      ) : null}
    </div>
  );
}
