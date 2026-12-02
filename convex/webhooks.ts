import { ConvexError, v } from "convex/values";
import { action, internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { requireRole, requireRoleInAction } from "./lib/auth";
import { writeAudit } from "./lib/auditWrite";
import { summarizeChanges } from "./lib/audit";
import { ROLE } from "./schema";
import { decryptToken, encryptToken } from "./lib/tokenCrypto";
import { queueDelivery } from "./lib/webhookEmit";
import {
  AUTO_PAUSE_AFTER,
  AUTO_PAUSE_REASON,
  DELIVERY_NOT_FAILED_MESSAGE,
  DELIVERY_NOT_FOUND_MESSAGE,
  DELIVERY_RETENTION_DAYS,
  MAX_ATTEMPTS,
  MAX_DESCRIPTION_LENGTH,
  MAX_ENDPOINTS,
  RETRY_DELAYS_MS,
  SIGNATURE_HEADER,
  TEST_EVENT,
  TIMEOUT_MS,
  UNHEALTHY_AFTER,
  WEBHOOK_DESCRIPTION_LONG_MESSAGE,
  WEBHOOK_EVENTS,
  WEBHOOK_EVENTS_REQUIRED_MESSAGE,
  WEBHOOK_KEY_MISSING_MESSAGE,
  WEBHOOK_LIMIT_MESSAGE,
  WEBHOOK_NOT_FOUND_MESSAGE,
  attemptError,
  attemptStatus,
  buildBody,
  generateSecret,
  healthAfterAttempt,
  isAllowLocalhost,
  nextRetryDelay,
  normaliseEvents,
  secretHint,
  signBody,
  signatureHeader,
  testEventData,
  urlLabel,
  validateWebhookUrl,
} from "./lib/webhooks";

// Outgoing webhooks (admin+). Events are queued by lib/webhookEmit.ts from
// the publish pipeline and the inbox; `deliver` sends them, signed, with
// retries. Signing secrets are encrypted with TOKEN_ENCRYPTION_KEY and only
// returned by `create` and `rotateSecret`.

const encryptionKey = () => process.env.TOKEN_ENCRYPTION_KEY?.trim() || null;

function checkUrl(raw: string): string {
  const check = validateWebhookUrl(raw, isAllowLocalhost(process.env));
  if (!check.ok) throw new ConvexError(check.message);
  return check.url;
}

function checkEvents(events: string[]) {
  const picked = normaliseEvents(events);
  if (!picked) throw new ConvexError(WEBHOOK_EVENTS_REQUIRED_MESSAGE);
  return picked;
}

function checkDescription(raw: string | undefined): string {
  const text = (raw ?? "").trim();
  if (text.length > MAX_DESCRIPTION_LENGTH) throw new ConvexError(WEBHOOK_DESCRIPTION_LONG_MESSAGE);
  return text;
}

/** An endpoint as the UI sees it: never the secret. */
function publicEndpoint(e: Doc<"webhookEndpoints">, createdByName: string | null) {
  return {
    _id: e._id,
    url: e.url,
    description: e.description,
    events: e.events,
    active: e.active,
    secretHint: e.secretHint,
    createdAt: e.createdAt,
    createdBy: e.createdBy,
    createdByName,
    consecutiveFailures: e.consecutiveFailures,
    unhealthy: e.consecutiveFailures >= UNHEALTHY_AFTER,
    /** Set when Cadence turned the endpoint off after AUTO_PAUSE_AFTER failures in a row. */
    pausedAt: e.pausedAt ?? null,
    pausedReason: e.pausedReason ?? null,
    lastAttemptAt: e.lastAttemptAt ?? null,
    lastSuccessAt: e.lastSuccessAt ?? null,
  };
}

// ---- Reads -------------------------------------------------------------------

/** Event list, limits and whether webhooks can be added here (admin+). */
export const config = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    return {
      events: WEBHOOK_EVENTS,
      encryptionKeySet: encryptionKey() !== null,
      allowLocalhost: isAllowLocalhost(process.env),
      maxEndpoints: MAX_ENDPOINTS,
      timeoutSeconds: TIMEOUT_MS / 1000,
      retryDelaysSeconds: RETRY_DELAYS_MS.map((ms) => ms / 1000),
      maxAttempts: MAX_ATTEMPTS,
      unhealthyAfter: UNHEALTHY_AFTER,
      autoPauseAfter: AUTO_PAUSE_AFTER,
      retentionDays: DELIVERY_RETENTION_DAYS,
      signatureHeader: SIGNATURE_HEADER,
    };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    const rows = await ctx.db.query("webhookEndpoints").order("desc").take(MAX_ENDPOINTS * 2);
    return await Promise.all(
      rows.map(async (e) => {
        const user = await ctx.db.get(e.createdBy);
        return publicEndpoint(e, user ? user.name || user.email || null : null);
      }),
    );
  },
});

const deliveryRow = (d: Doc<"webhookDeliveries">) => ({
  _id: d._id,
  endpointId: d.endpointId,
  event: d.event,
  eventId: d.eventId,
  summary: d.summary ?? null,
  status: d.status,
  attempts: d.attempts,
  httpStatus: d.httpStatus ?? null,
  durationMs: d.durationMs ?? null,
  error: d.error ?? null,
  nextAttemptAt: d.nextAttemptAt ?? null,
  lastAttemptAt: d.lastAttemptAt ?? null,
  test: d.test ?? false,
  redeliveryOf: d.redeliveryOf ?? null,
  ts: d.ts,
});

/** Recent deliveries, newest first; all endpoints or one (admin+). */
export const deliveries = query({
  args: { endpointId: v.optional(v.id("webhookEndpoints")), limit: v.optional(v.number()) },
  handler: async (ctx, { endpointId, limit }) => {
    await requireRole(ctx, "admin");
    const n = Math.min(Math.max(Math.floor(limit ?? 50), 1), 200);
    const rows = endpointId
      ? await ctx.db
          .query("webhookDeliveries")
          .withIndex("by_endpoint_ts", (q) => q.eq("endpointId", endpointId))
          .order("desc")
          .take(n)
      : await ctx.db.query("webhookDeliveries").withIndex("by_ts").order("desc").take(n);
    return rows.map(deliveryRow);
  },
});

/**
 * One delivery with the body sent (admin+). The reply body is not kept;
 * `responseSnippet` stays null (older rows may still hold one, and it is not
 * shown).
 */
export const delivery = query({
  args: { id: v.id("webhookDeliveries") },
  handler: async (ctx, { id }) => {
    await requireRole(ctx, "admin");
    const d = await ctx.db.get(id);
    if (!d) return null;
    return { ...deliveryRow(d), body: d.body, responseSnippet: null as string | null };
  },
});

// ---- Create and rotate (actions: real randomness for the secret) ----------------

export const create = action({
  args: { url: v.string(), description: v.optional(v.string()), events: v.array(v.string()) },
  handler: async (ctx, args): Promise<{ id: Id<"webhookEndpoints">; secret: string }> => {
    const me = await requireRoleInAction(ctx, "admin");
    const key = encryptionKey();
    if (!key) throw new ConvexError(WEBHOOK_KEY_MISSING_MESSAGE);
    const url = checkUrl(args.url);
    const events = checkEvents(args.events);
    const description = checkDescription(args.description);
    const secret = generateSecret();
    const secretEncrypted = await encryptToken(secret, key);
    const id: Id<"webhookEndpoints"> = await ctx.runMutation(internal.webhooks.insertEndpoint, {
      actorId: me.userId,
      actorRole: me.role,
      url,
      description,
      events,
      secretEncrypted,
      secretHint: secretHint(secret),
    });
    return { id, secret };
  },
});

export const insertEndpoint = internalMutation({
  args: {
    actorId: v.id("users"),
    actorRole: ROLE,
    url: v.string(),
    description: v.string(),
    events: v.array(v.string()),
    secretEncrypted: v.string(),
    secretHint: v.string(),
  },
  handler: async (ctx, { actorId, actorRole, ...data }) => {
    const existing = await ctx.db.query("webhookEndpoints").take(MAX_ENDPOINTS);
    if (existing.length >= MAX_ENDPOINTS) throw new ConvexError(WEBHOOK_LIMIT_MESSAGE);
    const id = await ctx.db.insert("webhookEndpoints", {
      ...data,
      active: true,
      createdBy: actorId,
      createdAt: Date.now(),
      consecutiveFailures: 0,
    });
    await writeAudit(ctx, { userId: actorId, role: actorRole }, {
      action: "webhook.create",
      targetType: "webhook",
      targetId: id,
      targetLabel: urlLabel(data.url),
      changes: summarizeChanges(null, { url: urlLabel(data.url), description: data.description || undefined, events: data.events }),
    });
    return id;
  },
});

/** Replace the signing secret; the old one stops working at once. Returns the new one. */
export const rotateSecret = action({
  args: { id: v.id("webhookEndpoints") },
  handler: async (ctx, { id }): Promise<{ secret: string }> => {
    const me = await requireRoleInAction(ctx, "admin");
    const key = encryptionKey();
    if (!key) throw new ConvexError(WEBHOOK_KEY_MISSING_MESSAGE);
    const secret = generateSecret();
    await ctx.runMutation(internal.webhooks.storeSecret, {
      actorId: me.userId,
      actorRole: me.role,
      id,
      secretEncrypted: await encryptToken(secret, key),
      secretHint: secretHint(secret),
    });
    return { secret };
  },
});

export const storeSecret = internalMutation({
  args: {
    actorId: v.id("users"),
    actorRole: ROLE,
    id: v.id("webhookEndpoints"),
    secretEncrypted: v.string(),
    secretHint: v.string(),
  },
  handler: async (ctx, { actorId, actorRole, id, secretEncrypted, secretHint: hint }) => {
    const endpoint = await ctx.db.get(id);
    if (!endpoint) throw new ConvexError(WEBHOOK_NOT_FOUND_MESSAGE);
    await ctx.db.patch(id, { secretEncrypted, secretHint: hint });
    await writeAudit(ctx, { userId: actorId, role: actorRole }, {
      action: "webhook.rotateSecret",
      targetType: "webhook",
      targetId: id,
      targetLabel: urlLabel(endpoint.url),
    });
  },
});

// ---- Edit, toggle, delete --------------------------------------------------------

async function loadEndpoint(ctx: MutationCtx, id: Id<"webhookEndpoints">) {
  const endpoint = await ctx.db.get(id);
  if (!endpoint) throw new ConvexError(WEBHOOK_NOT_FOUND_MESSAGE);
  return endpoint;
}

export const update = mutation({
  args: {
    id: v.id("webhookEndpoints"),
    url: v.optional(v.string()),
    description: v.optional(v.string()),
    events: v.optional(v.array(v.string())),
  },
  handler: async (ctx, { id, ...args }) => {
    const me = await requireRole(ctx, "admin");
    const endpoint = await loadEndpoint(ctx, id);
    const patch: Partial<Doc<"webhookEndpoints">> = {};
    if (args.url !== undefined) patch.url = checkUrl(args.url);
    if (args.description !== undefined) patch.description = checkDescription(args.description);
    if (args.events !== undefined) patch.events = checkEvents(args.events);
    const changes = summarizeChanges(endpoint, patch).map((c) =>
      c.field === "url" ? { ...c, before: urlLabel(endpoint.url), after: urlLabel(patch.url ?? endpoint.url) } : c,
    );
    if (changes.length === 0) return;
    await ctx.db.patch(id, patch);
    await writeAudit(ctx, me, {
      action: "webhook.update",
      targetType: "webhook",
      targetId: id,
      targetLabel: urlLabel(patch.url ?? endpoint.url),
      changes,
    });
  },
});

/** Turn an endpoint on or off. Turning it on clears the failure streak and any auto-pause. */
export const setActive = mutation({
  args: { id: v.id("webhookEndpoints"), active: v.boolean() },
  handler: async (ctx, { id, active }) => {
    const me = await requireRole(ctx, "admin");
    const endpoint = await loadEndpoint(ctx, id);
    if (endpoint.active === active) return;
    await ctx.db.patch(
      id,
      active ? { active, consecutiveFailures: 0, pausedAt: undefined, pausedReason: undefined } : { active },
    );
    await writeAudit(ctx, me, {
      action: "webhook.toggle",
      targetType: "webhook",
      targetId: id,
      targetLabel: urlLabel(endpoint.url),
      changes: [{ field: "active", before: String(endpoint.active), after: String(active) }],
    });
  },
});

/** Delete an endpoint and its delivery history. */
export const remove = mutation({
  args: { id: v.id("webhookEndpoints") },
  handler: async (ctx, { id }) => {
    const me = await requireRole(ctx, "admin");
    const endpoint = await loadEndpoint(ctx, id);
    await ctx.db.delete(id);
    await ctx.scheduler.runAfter(0, internal.webhooks.purgeDeliveries, { endpointId: id });
    await writeAudit(ctx, me, {
      action: "webhook.delete",
      targetType: "webhook",
      targetId: id,
      targetLabel: urlLabel(endpoint.url),
    });
  },
});

const PURGE_BATCH = 500;

export const purgeDeliveries = internalMutation({
  args: { endpointId: v.id("webhookEndpoints") },
  handler: async (ctx, { endpointId }) => {
    const rows = await ctx.db
      .query("webhookDeliveries")
      .withIndex("by_endpoint_ts", (q) => q.eq("endpointId", endpointId))
      .take(PURGE_BATCH);
    for (const r of rows) await ctx.db.delete(r._id);
    if (rows.length === PURGE_BATCH) await ctx.scheduler.runAfter(0, internal.webhooks.purgeDeliveries, { endpointId });
  },
});

// ---- Test and redeliver ------------------------------------------------------------

/** Send a `webhook.test` event now (one attempt, no retries). Works while turned off. */
export const sendTest = mutation({
  args: { id: v.id("webhookEndpoints") },
  handler: async (ctx, { id }) => {
    await requireRole(ctx, "admin");
    const endpoint = await loadEndpoint(ctx, id);
    const now = Date.now();
    const eventId = `evt_test_${now.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    return await queueDelivery(ctx, {
      endpointId: endpoint._id,
      event: TEST_EVENT,
      eventId,
      body: buildBody(eventId, TEST_EVENT, now, testEventData()),
      now,
      test: true,
    });
  },
});

/** Send a failed delivery again, as a new delivery with the same body and event id. */
export const redeliver = mutation({
  args: { deliveryId: v.id("webhookDeliveries") },
  handler: async (ctx, { deliveryId }) => {
    await requireRole(ctx, "admin");
    const d = await ctx.db.get(deliveryId);
    if (!d) throw new ConvexError(DELIVERY_NOT_FOUND_MESSAGE);
    if (d.status !== "failed") throw new ConvexError(DELIVERY_NOT_FAILED_MESSAGE);
    await loadEndpoint(ctx, d.endpointId);
    return await queueDelivery(ctx, {
      endpointId: d.endpointId,
      event: d.event,
      eventId: d.eventId,
      body: d.body,
      summary: d.summary,
      now: Date.now(),
      test: d.test,
      redeliveryOf: d._id,
    });
  },
});

// ---- Sending -------------------------------------------------------------------------

export const loadForDelivery = internalQuery({
  args: { deliveryId: v.id("webhookDeliveries") },
  handler: async (ctx, { deliveryId }) => {
    const delivery = await ctx.db.get(deliveryId);
    if (!delivery) return null;
    const endpoint = await ctx.db.get(delivery.endpointId);
    return { delivery, endpoint };
  },
});

/** One attempt at one delivery. Records the outcome and schedules any retry. */
export const deliver = internalAction({
  args: { deliveryId: v.id("webhookDeliveries") },
  handler: async (ctx, { deliveryId }): Promise<void> => {
    const loaded: { delivery: Doc<"webhookDeliveries">; endpoint: Doc<"webhookEndpoints"> | null } | null =
      await ctx.runQuery(internal.webhooks.loadForDelivery, { deliveryId });
    if (!loaded) return;
    const { delivery, endpoint } = loaded;
    if (delivery.status === "delivered" || delivery.status === "failed") return;
    const attempt: number = delivery.attempts + 1;
    type Outcome = { ok: boolean; httpStatus?: number; durationMs?: number; error?: string; final?: boolean };
    const record = async (r: Outcome): Promise<void> => {
      await ctx.runMutation(internal.webhooks.recordAttempt, { deliveryId, attempt, ...r });
    };

    if (!endpoint) return await record({ ok: false, error: "The webhook was deleted.", final: true });
    if (!endpoint.active && !delivery.test && !delivery.redeliveryOf) {
      return await record({ ok: false, error: "The webhook is turned off.", final: true });
    }
    const check = validateWebhookUrl(endpoint.url, isAllowLocalhost(process.env));
    if (!check.ok) return await record({ ok: false, error: check.message, final: true });
    const key = encryptionKey();
    if (!key) return await record({ ok: false, error: WEBHOOK_KEY_MISSING_MESSAGE, final: true });
    let secret: string;
    try {
      secret = await decryptToken(endpoint.secretEncrypted, key);
    } catch {
      return await record({ ok: false, error: "The signing secret can't be read. Rotate it.", final: true });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signatureHeader(timestamp, await signBody(secret, timestamp, delivery.body));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const started = Date.now();
    try {
      const res = await fetch(check.url, {
        method: "POST",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Cadence-Webhooks/1.0",
          "X-Cadence-Event": delivery.event,
          "X-Cadence-Delivery": deliveryId,
          [SIGNATURE_HEADER]: signature,
        },
        body: delivery.body,
      });
      // The reply body is never read or stored: a URL whose name resolves to
      // a private address would otherwise let an admin read internal pages.
      await res.body?.cancel().catch(() => undefined);
      const durationMs = Date.now() - started;
      const outcome = attemptStatus(res);
      await record({ ok: outcome.ok, httpStatus: res.status, durationMs, ...(outcome.error ? { error: outcome.error } : {}) });
    } catch (e) {
      await record({ ok: false, durationMs: Date.now() - started, error: attemptError(null, e) });
    } finally {
      clearTimeout(timer);
    }
  },
});

export const recordAttempt = internalMutation({
  args: {
    deliveryId: v.id("webhookDeliveries"),
    attempt: v.number(),
    ok: v.boolean(),
    httpStatus: v.optional(v.number()),
    durationMs: v.optional(v.number()),
    error: v.optional(v.string()),
    final: v.optional(v.boolean()),
  },
  handler: async (ctx, { deliveryId, attempt, ok, final, ...result }) => {
    const d = await ctx.db.get(deliveryId);
    // Ignore a stale or duplicate attempt.
    if (!d || d.attempts !== attempt - 1 || d.status === "delivered" || d.status === "failed") return;
    const now = Date.now();
    const delay = ok || final || d.test ? null : nextRetryDelay(attempt);
    const status = ok ? "delivered" : delay === null ? "failed" : "retrying";
    await ctx.db.patch(deliveryId, {
      status,
      attempts: attempt,
      lastAttemptAt: now,
      httpStatus: result.httpStatus,
      durationMs: result.durationMs,
      error: ok ? undefined : result.error,
      nextAttemptAt: delay === null ? undefined : now + delay,
    });
    if (delay !== null) await ctx.scheduler.runAfter(delay, internal.webhooks.deliver, { deliveryId });

    // Only real sends count towards the endpoint's health: not test sends,
    // and not attempts stopped before sending (`final`).
    const endpoint = final || d.test ? null : await ctx.db.get(d.endpointId);
    if (endpoint) {
      const health = healthAfterAttempt(endpoint, ok, now);
      await ctx.db.patch(endpoint._id, health.patch);
      if (health.autoPaused) {
        await writeAudit(ctx, null, {
          action: "webhook.toggle",
          targetType: "webhook",
          targetId: endpoint._id,
          targetLabel: urlLabel(endpoint.url),
          severity: "warn",
          changes: [
            { field: "active", before: "true", after: "false" },
            { field: "pausedReason", after: AUTO_PAUSE_REASON },
          ],
        });
      }
    }
  },
});

// ---- Retention ------------------------------------------------------------------------

/** Delete deliveries older than 30 days (cron). */
export const prune = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - DELIVERY_RETENTION_DAYS * 86_400_000;
    const rows = await ctx.db
      .query("webhookDeliveries")
      .withIndex("by_ts", (q) => q.lt("ts", cutoff))
      .take(PURGE_BATCH);
    for (const r of rows) await ctx.db.delete(r._id);
    if (rows.length === PURGE_BATCH) await ctx.scheduler.runAfter(0, internal.webhooks.prune, {});
    return rows.length;
  },
});

