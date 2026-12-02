import type { FunctionReturnType } from "convex/server";
import { CircleCheck, CircleX, Clock, RotateCw } from "lucide-react";
import type { api } from "@/convex/_generated/api";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { ToneKey } from "../../ui/tones";

export type WebhookConfig = FunctionReturnType<typeof api.webhooks.config>;
export type Endpoint = FunctionReturnType<typeof api.webhooks.list>[number];
export type Delivery = FunctionReturnType<typeof api.webhooks.deliveries>[number];
export type DeliveryStatus = Delivery["status"];

export const DELIVERY_STATUSES: readonly DeliveryStatus[] = ["delivered", "retrying", "failed", "pending"];

/** Delivered green, retrying amber, failed red, pending blue; always with an icon and label. */
export const STATUS_TONE: Record<DeliveryStatus, ToneKey> = {
  delivered: "success",
  retrying: "warn",
  failed: "danger",
  pending: "info",
};

export const STATUS_ICON = { delivered: CircleCheck, retrying: RotateCw, failed: CircleX, pending: Clock } as const;

export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** The endpoint's description, or its host when it has none. */
export function endpointName(e: Pick<Endpoint, "description" | "url">): string {
  return e.description.trim() || hostOf(e.url);
}

type EventKey = keyof Dictionary["adminBlocks"]["webhooks"]["events"];

/** Dictionary keys use "_" where event names use "." ("post.published" -> post_published). */
function eventCopy(t: Dictionary, event: string) {
  const events = t.adminBlocks.webhooks.events;
  const key = event.replace(".", "_");
  return key in events ? events[key as EventKey] : null;
}

export function eventLabel(t: Dictionary, event: string): string {
  return eventCopy(t, event)?.label ?? event;
}

export function eventHint(t: Dictionary, event: string): string | null {
  return eventCopy(t, event)?.hint ?? null;
}
