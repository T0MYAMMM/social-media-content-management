"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import { Eye, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CopyButton } from "@/components/shared/copy-button";
import { NumberedPagination } from "@/components/shared/numbered-pagination";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { cn } from "@/lib/utils";
import { TONES } from "../../ui/tones";
import {
  DELIVERY_STATUSES,
  STATUS_ICON,
  STATUS_TONE,
  endpointName,
  eventLabel,
  type Delivery,
  type DeliveryStatus,
  type Endpoint,
  type WebhookConfig,
} from "./types";

const ALL = "all";
const FETCH_LIMIT = 200;
const PAGE_SIZE = 25;

export type DeliveryFilters = { endpoint?: string; status?: DeliveryStatus; page: number };

export function StatusBadge({ status }: { status: DeliveryStatus }) {
  const c = useI18n().t.adminBlocks.webhooks.deliveries;
  const Icon = STATUS_ICON[status];
  return (
    <Badge variant="outline" className={cn("gap-1.5", TONES[STATUS_TONE[status]].badge)}>
      <Icon aria-hidden />
      {c.statuses[status]}
    </Badge>
  );
}

/**
 * The latest deliveries (up to 200), filtered by endpoint (server) and status
 * (here), 25 per page. Failed ones can be sent again; Details shows the body
 * sent and the start of the reply.
 */
export function DeliveriesTab({
  endpoints,
  config,
  filters,
  onFiltersChange,
}: {
  endpoints: Endpoint[];
  config: WebhookConfig;
  filters: DeliveryFilters;
  onFiltersChange: (patch: Partial<DeliveryFilters>) => void;
}) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.webhooks.deliveries;
  const endpoint = endpoints.find((e) => e._id === filters.endpoint);
  const result = useQuery(api.webhooks.deliveries, { endpointId: endpoint?._id, limit: FETCH_LIMIT });
  const [openId, setOpenId] = React.useState<Id<"webhookDeliveries"> | null>(null);

  const byId = new Map(endpoints.map((e) => [e._id as string, e]));
  const rows = (result ?? []).filter((d) => !filters.status || d.status === filters.status);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(filters.page, totalPages);
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const filtered = Boolean(endpoint || filters.status);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="delivery-endpoint">{c.endpoint}</Label>
          <Select
            value={endpoint?._id ?? ALL}
            onValueChange={(v) => onFiltersChange({ endpoint: v === ALL ? undefined : v, page: 1 })}
          >
            <SelectTrigger id="delivery-endpoint" className="h-11 w-64 max-w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{c.allEndpoints}</SelectItem>
              {endpoints.map((e) => (
                <SelectItem key={e._id} value={e._id}>
                  {endpointName(e)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="delivery-status">{c.status}</Label>
          <Select
            value={filters.status ?? ALL}
            onValueChange={(v) => onFiltersChange({ status: v === ALL ? undefined : (v as DeliveryStatus), page: 1 })}
          >
            <SelectTrigger id="delivery-status" className="h-11 w-48 max-w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{c.allStatuses}</SelectItem>
              {DELIVERY_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {c.statuses[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card className="gap-0 py-0" aria-busy={result === undefined}>
        {result === undefined ? (
          <p role="status" className="flex items-center gap-2 px-5 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {t.common.loading}
          </p>
        ) : rows.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">{filtered ? c.emptyFiltered : c.empty}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">{c.when}</TableHead>
                <TableHead>{c.event}</TableHead>
                <TableHead>{c.endpoint}</TableHead>
                <TableHead>{c.status}</TableHead>
                <TableHead>{c.response}</TableHead>
                <TableHead className="pr-5 text-right">
                  <span className="sr-only">{c.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((d) => (
                <DeliveryRow
                  key={d._id}
                  delivery={d}
                  endpoint={byId.get(d.endpointId)}
                  maxAttempts={config.maxAttempts}
                  onOpen={() => setOpenId(d._id)}
                />
              ))}
            </TableBody>
          </Table>
        )}
        {result && result.length > 0 ? (
          <p className="border-t px-5 py-3 text-xs text-muted-foreground">
            {fmt(c.note, { count: f.number(FETCH_LIMIT), days: config.retentionDays })}
          </p>
        ) : null}
      </Card>

      {rows.length > PAGE_SIZE ? (
        <NumberedPagination
          page={page}
          totalPages={totalPages}
          total={rows.length}
          pageSize={PAGE_SIZE}
          onPageChange={(p) => onFiltersChange({ page: p })}
        />
      ) : null}

      <DeliveryDialog
        id={openId}
        endpoints={byId}
        maxAttempts={config.maxAttempts}
        onClose={() => setOpenId(null)}
      />
    </div>
  );
}

function useRedeliver() {
  const t = useI18n().t;
  const redeliver = useMutation(api.webhooks.redeliver);
  const [busy, setBusy] = React.useState(false);
  const run = async (id: Id<"webhookDeliveries">) => {
    setBusy(true);
    try {
      await redeliver({ deliveryId: id });
      toast.success(t.adminBlocks.webhooks.deliveries.redelivered);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };
  return { run, busy };
}

function ResponseText({ d }: { d: Delivery }) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.webhooks.deliveries;
  // "HTTP 500" says nothing the status line doesn't; other errors (timeout,
  // redirect, network) are shown in the reader's language.
  const error = d.error && !/^HTTP \d{3}$/.test(d.error) ? translateServerMessage(d.error, t) : null;
  if (d.httpStatus === null && !error) return <span className="text-muted-foreground">{c.waiting}</span>;
  return (
    <span className="block space-y-0.5">
      {d.httpStatus !== null ? (
        <span className="block tabular-nums">
          {fmt(c.httpStatus, { status: d.httpStatus })}
          {d.durationMs !== null ? ` · ${fmt(c.duration, { ms: f.number(d.durationMs) })}` : ""}
        </span>
      ) : null}
      {error ? <span className="line-clamp-2 block break-words text-muted-foreground">{error}</span> : null}
    </span>
  );
}

function DeliveryRow({
  delivery: d,
  endpoint,
  maxAttempts,
  onOpen,
}: {
  delivery: Delivery;
  endpoint: Endpoint | undefined;
  maxAttempts: number;
  onOpen: () => void;
}) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.webhooks.deliveries;
  const { run, busy } = useRedeliver();
  const label = eventLabel(t, d.event);
  const when = f.dateTime(d.ts, { dateStyle: "medium", timeStyle: "short" });

  return (
    <TableRow>
      <TableCell className="pl-5 align-top whitespace-nowrap">
        <time dateTime={new Date(d.ts).toISOString()} title={when}>
          {f.relative(d.ts)}
        </time>
      </TableCell>
      <TableCell className="max-w-64 align-top whitespace-normal">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium">{label}</span>
          {d.test ? (
            <Badge variant="outline" className={TONES.neutral.badge}>
              {c.test}
            </Badge>
          ) : null}
          {d.redeliveryOf ? (
            <Badge variant="outline" className={TONES.neutral.badge}>
              {c.resent}
            </Badge>
          ) : null}
        </span>
        {d.summary ? <span className="mt-0.5 block text-xs break-words text-muted-foreground">{d.summary}</span> : null}
      </TableCell>
      <TableCell className="max-w-48 align-top whitespace-normal break-words">
        {endpoint ? endpointName(endpoint) : <span className="text-muted-foreground">{c.deletedEndpoint}</span>}
      </TableCell>
      <TableCell className="align-top">
        <StatusBadge status={d.status} />
        <span className="mt-1 block text-xs whitespace-nowrap text-muted-foreground">
          {d.status === "retrying" && d.nextAttemptAt
            ? fmt(c.nextAttempt, { time: f.relative(d.nextAttemptAt) })
            : d.attempts > 0
              ? fmt(c.attempts, { count: d.attempts, max: d.test ? 1 : maxAttempts })
              : null}
        </span>
      </TableCell>
      <TableCell className="max-w-56 align-top text-sm whitespace-normal">
        <ResponseText d={d} />
      </TableCell>
      <TableCell className="pr-5 align-top">
        <div className="flex justify-end gap-1">
          {d.status === "failed" ? (
            <Button
              variant="outline"
              onClick={() => void run(d._id)}
              disabled={busy}
              aria-label={fmt(c.redeliverFor, { event: label })}
            >
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
              <span className="hidden xl:inline">{c.redeliver}</span>
            </Button>
          ) : null}
          <Button
            variant="ghost"
            onClick={onOpen}
            aria-label={fmt(c.detailsFor, { event: label, time: when })}
          >
            <Eye aria-hidden />
            <span className="hidden xl:inline">{c.details}</span>
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

function pretty(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

function DeliveryDialog({
  id,
  endpoints,
  maxAttempts,
  onClose,
}: {
  id: Id<"webhookDeliveries"> | null;
  endpoints: Map<string, Endpoint>;
  maxAttempts: number;
  onClose: () => void;
}) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.webhooks.deliveries;
  const d = useQuery(api.webhooks.delivery, id ? { id } : "skip");
  const { run, busy } = useRedeliver();
  const endpoint = d ? endpoints.get(d.endpointId) : undefined;

  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{c.detail.title}</DialogTitle>
          <DialogDescription>
            {d ? `${eventLabel(t, d.event)} · ${f.dateTime(d.ts, { dateStyle: "medium", timeStyle: "medium" })}` : ""}
          </DialogDescription>
        </DialogHeader>

        {d === undefined ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {t.common.loading}
          </p>
        ) : d === null ? (
          <p className="text-sm text-muted-foreground">{c.detail.missing}</p>
        ) : (
          <div className="min-w-0 space-y-5">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">{c.status}</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  <StatusBadge status={d.status} />
                  <span className="text-xs text-muted-foreground">
                    {fmt(c.attempts, { count: d.attempts, max: d.test ? 1 : maxAttempts })}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{c.endpoint}</dt>
                <dd className="mt-1 break-words">{endpoint ? endpointName(endpoint) : c.deletedEndpoint}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{c.response}</dt>
                <dd className="mt-1">
                  <ResponseText d={d} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{c.detail.eventId}</dt>
                <dd className="mt-1 font-mono text-xs break-all">{d.eventId}</dd>
              </div>
            </dl>

            <section className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium">{c.detail.body}</h3>
                <CopyButton value={d.body} label={c.detail.copyBody} />
              </div>
              <pre className="max-h-72 overflow-auto rounded-md border bg-surface-2/60 p-3 font-mono text-xs leading-relaxed">
                {pretty(d.body)}
              </pre>
            </section>

            <section className="space-y-1.5">
              <h3 className="text-sm font-medium">{c.detail.response}</h3>
              {d.responseSnippet ? (
                <pre className="max-h-40 overflow-auto rounded-md border bg-surface-2/60 p-3 font-mono text-xs break-all whitespace-pre-wrap">
                  {d.responseSnippet}
                </pre>
              ) : (
                <p className="text-sm text-muted-foreground">{c.detail.noResponse}</p>
              )}
            </section>
          </div>
        )}

        <DialogFooter>
          {d && d.status === "failed" ? (
            <Button variant="outline" onClick={() => void run(d._id)} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
              {c.redeliver}
            </Button>
          ) : null}
          <Button onClick={onClose}>{c.detail.close}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
