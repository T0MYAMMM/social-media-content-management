import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import { buildBody, payloadSummary, type WebhookEvent } from "./webhooks";

// Queue a webhook event from inside the mutation that caused it, so the
// delivery rows commit (or roll back) with the change. Sending happens in
// webhooks.deliver, scheduled here.

/** Queue `event` for every active endpoint subscribed to it. Never throws. */
export async function emitWebhook(ctx: MutationCtx, event: WebhookEvent, data: Record<string, unknown>): Promise<void> {
  try {
    const endpoints = await ctx.db
      .query("webhookEndpoints")
      .withIndex("by_active", (q) => q.eq("active", true))
      .collect();
    const targets = endpoints.filter((e) => e.events.includes(event));
    if (targets.length === 0) return;
    const now = Date.now();
    const eventId = `evt_${now.toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const body = buildBody(eventId, event, now, data);
    const summary = payloadSummary(data) ?? undefined;
    for (const endpoint of targets) {
      await queueDelivery(ctx, { endpointId: endpoint._id, event, eventId, body, summary, now });
    }
  } catch (e) {
    // A webhook problem must never undo a publish or an inbox write.
    console.error(`webhook emit failed for ${event}: ${e instanceof Error ? e.message : "unknown error"}`);
  }
}

/** Insert a pending delivery and send it now. */
export async function queueDelivery(
  ctx: MutationCtx,
  d: {
    endpointId: Id<"webhookEndpoints">;
    event: string;
    eventId: string;
    body: string;
    summary?: string;
    now: number;
    test?: boolean;
    redeliveryOf?: Id<"webhookDeliveries">;
  },
): Promise<Id<"webhookDeliveries">> {
  const { now, ...rest } = d;
  const id = await ctx.db.insert("webhookDeliveries", { ...rest, status: "pending", attempts: 0, ts: now });
  await ctx.scheduler.runAfter(0, internal.webhooks.deliver, { deliveryId: id });
  return id;
}
