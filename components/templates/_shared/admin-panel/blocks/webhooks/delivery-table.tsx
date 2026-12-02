"use client";

import * as React from "react";
import { RefreshCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DELIVERY_META } from "./seed";
import type { WebhookDelivery, WebhookEndpoint } from "./types";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";

export function DeliveryTable({
  deliveries,
  endpoints,
}: {
  deliveries: WebhookDelivery[];
  endpoints: WebhookEndpoint[];
}) {
  const { t, f } = useI18n();
  const c = t.adminBlocks.webhooks;
  const formatTime = (iso: string) =>
    f.dateTime(new Date(iso), { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
  return (
    <div role="table" aria-label={c.tableLabel} className="divide-y rounded-lg border bg-card">
      <div
        role="row"
        className="grid grid-cols-[80px_1fr_140px_60px_60px_28px] gap-2 px-3 py-2 text-xs uppercase tracking-wide text-muted-foreground"
      >
        <span role="columnheader">{c.when}</span>
        <span role="columnheader">{c.endpointEvent}</span>
        <span role="columnheader">{c.status}</span>
        <span role="columnheader" className="text-right">HTTP</span>
        <span role="columnheader" className="text-right">ms</span>
        <span role="columnheader" aria-label={t.common.actions} />
      </div>
      {deliveries.map((d) => {
        const endpoint = endpoints.find((e) => e.id === d.endpointId);
        const meta = DELIVERY_META[d.status];
        return (
          <div
            role="row"
            key={d.id}
            className="grid grid-cols-[80px_1fr_140px_60px_60px_28px] items-center gap-2 px-3 py-2 text-xs"
          >
            <time
              role="cell"
              dateTime={d.at}
              className="font-mono text-xs text-muted-foreground"
            >
              {formatTime(d.at)}
            </time>
            <div role="cell" className="min-w-0">
              <p className="truncate font-medium">{endpoint?.description ?? c.deleted}</p>
              <p className="truncate font-mono text-xs text-muted-foreground">{d.event}</p>
            </div>
            <div role="cell" className="flex items-center gap-1.5">
              <Badge variant="outline" className={"text-xs uppercase " + meta.tone}>
                {c.deliveryStatuses[d.status]}
              </Badge>
              {d.attempt > 0 && (
                <span className="font-mono text-xs text-muted-foreground">×{d.attempt + 1}</span>
              )}
            </div>
            <span role="cell" className="text-right font-mono text-xs text-muted-foreground">
              {d.httpCode || c.none}
            </span>
            <span role="cell" className="text-right font-mono text-xs tabular-nums text-muted-foreground">
              {d.durationMs}
            </span>
            <Button
              role="cell"
              variant="ghost"
              size="icon"
              className="size-6"
              aria-label={fmt(c.retryDelivery, { id: d.id })}
              title={c.retry}
            >
              <RefreshCcw className="size-3" />
            </Button>
          </div>
        );
      })}
    </div>
  );
}

