"use client";

import * as React from "react";
import { Plus, Webhook } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SAMPLE_PAYLOAD, SAMPLE_SIGNATURE } from "./seed";
import { useWebhooksBindings } from "./bindings";
import { EndpointRow } from "./endpoint-row";
import { DeliveryTable } from "./delivery-table";
import { BlockHeader } from "../../ui/block-header";
import { EmptyState } from "../../ui/empty-state";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";

/** Real admin-panel "Webhooks" block — fifth BS-pattern impl.
 *  Pure client demo: endpoint list (active/paused/failing) with
 *  per-row pause/resume/test/rotate-secret/delete, recent deliveries
 *  table with HTTP code + retry count + replay, and a payload preview
 *  showing HMAC-SHA256 signature header that real impl would emit.
 *  No persistence. */
export function WebhooksBlockView() {
  const { endpoints, deliveries, togglePause, remove, fire } = useWebhooksBindings();
  const activeCount = endpoints.filter((e) => e.status === "active").length;
  const failingCount = endpoints.filter((e) => e.status === "failing").length;
  const last24h = deliveries.length;
  const { t, f } = useI18n();
  const c = t.adminBlocks.webhooks;
  const successRate = f.percent(
    deliveries.filter((d) => d.status === "delivered").length / Math.max(1, deliveries.length),
    0,
  );

  return (
    <div className="space-y-6 p-6">
      <BlockHeader
        title={c.title}
        meta={fmt(c.meta, {
          endpoints: f.plural(endpoints.length, c.endpointCount),
          active: activeCount,
          failing: failingCount,
          deliveries: last24h,
          rate: successRate,
        })}
        actions={
          <Button size="sm" className="gap-1.5">
            <Plus className="size-3.5" />
            {c.addEndpoint}
          </Button>
        }
      />

      <Tabs defaultValue="endpoints">
        <TabsList>
          <TabsTrigger value="endpoints" className="text-xs">
            {c.tabs.endpoints}
          </TabsTrigger>
          <TabsTrigger value="deliveries" className="text-xs">
            {c.tabs.deliveries}
          </TabsTrigger>
          <TabsTrigger value="payload" className="text-xs">
            {c.tabs.payload}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="endpoints" className="mt-4">
          {endpoints.length === 0 ? (
            <EmptyState icon={Webhook} label={c.noEndpoints} hint={c.noEndpointsHint} />
          ) : (
            <div className="divide-y rounded-lg border bg-card">
              {endpoints.map((e) => (
                <EndpointRow
                  key={e.id}
                  endpoint={e}
                  onToggle={() => togglePause(e.id)}
                  onDelete={() => remove(e.id)}
                  onFire={() => fire(e.id)}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="deliveries" className="mt-4">
          <DeliveryTable deliveries={deliveries} endpoints={endpoints} />
        </TabsContent>

        <TabsContent value="payload" className="mt-4 space-y-3">
          <div>
            <p className="text-xs uppercase text-muted-foreground">{c.sampleBody}</p>
            <pre className="mt-1 overflow-x-auto rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-relaxed">
              {SAMPLE_PAYLOAD}
            </pre>
          </div>
          <div>
            <p className="text-xs uppercase text-muted-foreground">{c.signatureHeader}</p>
            <pre className="mt-1 overflow-x-auto rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-relaxed">
              {SAMPLE_SIGNATURE}
            </pre>
          </div>
          <p className="text-xs text-muted-foreground">
            {rich(c.verifyWith, {
              formula: <code className="font-mono">HMAC-SHA256(secret, `${"${t}"}.${"${body}"}`)</code>,
            })}
          </p>
        </TabsContent>
      </Tabs>

      <p className="text-xs text-muted-foreground">
        {c.demoNote}
      </p>
    </div>
  );
}
