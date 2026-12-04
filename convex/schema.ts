import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// Cadence — Social Content OS schema (Convex Cloud target).
// authTables = @convex-dev/auth. Content tables model the end-to-end pipeline
// (ideation -> production -> release) for Instagram + Threads, plus RAG chunks
// for the AI copilot. The Convex-backed store maps each table 1:1 (id <-> _id).

export const PLATFORM = v.union(v.literal("instagram"), v.literal("threads"));
export const FORMAT = v.union(
  v.literal("post"),
  v.literal("reel"),
  v.literal("carousel"),
  v.literal("story"),
  v.literal("thread"),
);
export const STAGE = v.union(
  v.literal("ideation"),
  v.literal("production"),
  v.literal("scheduled"),
  v.literal("publishing"), // claimed by the publisher (set only by the release machine)
  v.literal("published"),
  v.literal("failed"), // retries exhausted / non-retryable; see lastError
);

export const ROLE = v.union(v.literal("owner"), v.literal("admin"), v.literal("editor"), v.literal("viewer"));

export default defineSchema({
  ...authTables,

  // authTables.users plus an optional workspace role (lib/roles.ts). Rows
  // without one resolve as before: the earliest user is the owner, the rest
  // are editors.
  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    role: v.optional(ROLE),
  })
    .index("email", ["email"])
    .index("phone", ["phone"])
    .index("by_role", ["role"]),

  // --- Connected accounts (IG + Threads). Token stored server-side only. ---
  socialAccounts: defineTable({
    platform: PLATFORM,
    handle: v.string(),
    displayName: v.string(),
    avatarUrl: v.string(),
    followers: v.number(),
    following: v.number(),
    connected: v.boolean(),
    lastSyncedAt: v.optional(v.number()),
    // OAuth result. `accessToken` is a secret: only internal functions may read
    // it, and every public shape goes through lib/accountTokens.redactAccount.
    platformUserId: v.optional(v.string()), // IG Business account id / Threads user id
    accessToken: v.optional(v.string()),
    tokenExpiresAt: v.optional(v.number()),
  }).index("by_platform", ["platform"]),

  // --- Ideation: spark -> exploring -> approved -> archived ---
  contentIdeas: defineTable({
    title: v.string(),
    hook: v.string(),
    notes: v.string(),
    status: v.union(
      v.literal("spark"),
      v.literal("exploring"),
      v.literal("approved"),
      v.literal("archived"),
    ),
    source: v.union(v.literal("ai"), v.literal("manual")),
    platform: v.optional(PLATFORM),
    tags: v.array(v.string()),
    score: v.number(), // 0-100 promise score
    createdAt: v.number(),
  })
    .index("by_status_createdAt", ["status", "createdAt"])
    .index("by_createdAt", ["createdAt"])
    // Ideation columns, best score first (ties: newest first).
    .index("by_status_score", ["status", "score"]),

  // --- Pipeline unit: a concrete piece of content moving through stages ---
  contentItems: defineTable({
    title: v.string(),
    platform: PLATFORM,
    format: FORMAT,
    caption: v.string(),
    // story slides / thread parts / sketch outline — flexible nested blob.
    bodyBlocks: v.optional(v.any()),
    mediaAssetIds: v.array(v.string()),
    ideaId: v.optional(v.string()),
    stage: STAGE,
    scheduledAt: v.optional(v.number()),
    publishedAt: v.optional(v.number()),
    externalId: v.optional(v.string()), // IG/Threads media id once published
    permalink: v.optional(v.string()),
    // Release machine bookkeeping (see lib/publishState.ts).
    lastError: v.optional(v.string()),
    attempts: v.optional(v.number()),
    nextAttemptAt: v.optional(v.number()), // retry backoff: not before this time
    publishingStartedAt: v.optional(v.number()),
    // Failed in a way that may already be live (unknown outcome, or posted but
    // not recorded). Never auto-retried; re-publishing needs explicit confirm.
    failureAmbiguous: v.optional(v.boolean()),
    createdAt: v.number(),
  })
    .index("by_stage_scheduledAt", ["stage", "scheduledAt"])
    .index("by_externalId", ["externalId"])
    .index("by_platform", ["platform"])
    .index("by_createdAt", ["createdAt"])
    // Pipeline columns, the Calendar and Pulse (contentViews.ts). Platform comes
    // first so a platform filter is an index range; "all" merges the two.
    .index("by_platform_stage_createdAt", ["platform", "stage", "createdAt"])
    .index("by_platform_stage_scheduledAt", ["platform", "stage", "scheduledAt"])
    .index("by_platform_stage_publishedAt", ["platform", "stage", "publishedAt"])
    // Pipeline search box: title and caption, filtered by column stage and platform.
    .searchIndex("search_title", { searchField: "title", filterFields: ["stage", "platform"] })
    .searchIndex("search_caption", { searchField: "caption", filterFields: ["stage", "platform"] }),

  // --- Media gallery: upload / google photos / drive / url / unsplash ---
  mediaAssets: defineTable({
    source: v.union(
      v.literal("upload"),
      v.literal("google-photos"),
      v.literal("gdrive"),
      v.literal("url"),
      v.literal("unsplash"),
    ),
    url: v.string(),
    storageId: v.optional(v.id("_storage")),
    thumbUrl: v.string(),
    width: v.number(),
    height: v.number(),
    alt: v.string(),
    tags: v.array(v.string()),
    createdAt: v.number(),
    // Where an imported file came from, e.g. `gp:<Google Photos media item id>`.
    // Used to skip photos that were imported before.
    externalId: v.optional(v.string()),
  })
    .index("by_createdAt", ["createdAt"])
    // Gallery pages filtered by source.
    .index("by_source_createdAt", ["source", "createdAt"])
    .index("by_externalId", ["externalId"]),

  // --- Per-user Google Photos Picker connection (features/integrations/google_photos.ts) ---
  // Tokens are secrets, sealed with TOKEN_ENCRYPTION_KEY (lib/tokenCrypto.ts).
  // Only internal functions read them; never in backups (not in BACKUP_TABLES).
  googleConnections: defineTable({
    userId: v.id("users"),
    refreshToken: v.string(),
    accessToken: v.optional(v.string()),
    accessTokenExpiresAt: v.optional(v.number()),
    scope: v.string(),
    connectedAt: v.number(),
    lastUsedAt: v.optional(v.number()),
  }).index("by_user", ["userId"]),

  // --- Inbox: comments / mentions / replies / DMs across platforms ---
  interactions: defineTable({
    accountId: v.optional(v.id("socialAccounts")),
    platform: PLATFORM,
    type: v.union(
      v.literal("comment"),
      v.literal("mention"),
      v.literal("reply"),
      v.literal("dm"),
    ),
    author: v.string(),
    authorAvatar: v.optional(v.string()),
    text: v.string(),
    sentiment: v.optional(
      v.union(v.literal("pos"), v.literal("neu"), v.literal("neg")),
    ),
    status: v.union(
      v.literal("unread"),
      v.literal("replied"),
      v.literal("archived"),
    ),
    externalId: v.optional(v.string()),
    ts: v.number(),
  })
    .index("by_status_ts", ["status", "ts"])
    .index("by_account_ts", ["accountId", "ts"])
    // Inbox pages: every segment and platform filter is one index range.
    .index("by_ts", ["ts"])
    .index("by_type_ts", ["type", "ts"])
    .index("by_platform_ts", ["platform", "ts"])
    .index("by_platform_status_ts", ["platform", "status", "ts"])
    .index("by_platform_type_ts", ["platform", "type", "ts"]),

  // --- Daily growth snapshots per account (for charts) ---
  analyticsSnapshots: defineTable({
    accountId: v.id("socialAccounts"),
    date: v.number(), // YYYYMMDD
    followers: v.number(),
    reach: v.number(),
    impressions: v.number(),
    engagement: v.number(), // engagement rate basis points (x1000)
    profileViews: v.number(),
  }).index("by_account_date", ["accountId", "date"]),

  // --- Per-post performance ---
  postMetrics: defineTable({
    contentItemId: v.optional(v.id("contentItems")),
    externalId: v.optional(v.string()),
    platform: PLATFORM,
    caption: v.string(),
    thumbUrl: v.string(),
    likes: v.number(),
    comments: v.number(),
    shares: v.number(),
    saves: v.number(),
    reach: v.number(),
    ts: v.number(),
  })
    .index("by_item", ["contentItemId"])
    .index("by_platform_external", ["platform", "externalId"])
    .index("by_ts", ["ts"]),

  // --- Brand profile singleton: the spine of RAG + idea generation ---
  brandProfile: defineTable({
    brandName: v.optional(v.string()),
    voice: v.optional(v.string()),
    pillars: v.optional(v.array(v.string())),
    audience: v.optional(v.string()),
    goals: v.optional(v.string()),
    dos: v.optional(v.array(v.string())),
    donts: v.optional(v.array(v.string())),
    tone: v.optional(v.string()),
    onboardedAt: v.optional(v.number()),
  }),

  // --- Site/branding singleton (theme, name) ---
  siteSettings: defineTable({
    siteName: v.optional(v.string()),
    tagline: v.optional(v.string()),
    ownerName: v.optional(v.string()),
    contactEmail: v.optional(v.string()),
    brandColor: v.optional(v.string()),
    themeDefault: v.optional(v.string()),
    logoUrl: v.optional(v.string()),
    faviconUrl: v.optional(v.string()),
    onboardedAt: v.optional(v.number()),
  }),

  // --- AI config singleton (model, prompt overlay, temperature) ---
  aiConfig: defineTable({
    model: v.optional(v.string()),
    systemOverlay: v.optional(v.string()),
    temperature: v.optional(v.number()),
    retrievalEnabled: v.optional(v.boolean()),
  }),

  // --- RAG chunks with native Convex vector index (Voyage voyage-3 = 1024) ---
  ragChunks: defineTable({
    sourceType: v.union(
      v.literal("idea"),
      v.literal("caption"),
      v.literal("post"),
      v.literal("profile"),
      v.literal("note"),
    ),
    sourceId: v.string(),
    text: v.string(),
    embedding: v.array(v.float64()),
    metadata: v.optional(v.any()),
    ts: v.number(),
  })
    .index("by_source", ["sourceType", "sourceId"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: 1024,
      filterFields: ["sourceType"],
    }),

  // --- Per-user in-app alert preferences (lib/notifications.ts); unset = default ---
  notificationPrefs: defineTable({
    userId: v.id("users"),
    publishFailed: v.optional(v.boolean()),
    publishSucceeded: v.optional(v.boolean()),
    inboxNew: v.optional(v.boolean()),
    tokenExpiring: v.optional(v.boolean()),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  // --- Per-user onboarding progress (lib/onboarding.ts): welcome dialog,
  // checklist dismissal, tours finished or skipped, help articles read. Id
  // arrays hold allow-listed ids only (deduped, capped at the list size). ---
  onboardingProgress: defineTable({
    userId: v.id("users"),
    welcomeSeenAt: v.optional(v.number()),
    checklistDismissedAt: v.optional(v.number()),
    toursDone: v.array(v.string()),
    toursSkipped: v.array(v.string()),
    articlesRead: v.array(v.string()),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  // --- Member invites (lib/invites.ts). Only the SHA-256 of the code is stored. ---
  invites: defineTable({
    email: v.string(), // normalised (trimmed, lower-case)
    role: v.union(v.literal("admin"), v.literal("editor"), v.literal("viewer")),
    tokenHash: v.string(),
    invitedBy: v.optional(v.id("users")), // absent when created from the CLI
    createdAt: v.number(),
    expiresAt: v.number(),
    acceptedAt: v.optional(v.number()),
    acceptedBy: v.optional(v.id("users")),
    revokedAt: v.optional(v.number()),
    revokedBy: v.optional(v.id("users")),
  })
    .index("by_tokenHash", ["tokenHash"])
    .index("by_email", ["email"])
    .index("by_createdAt", ["createdAt"]),

  // --- Audit log: who did what (lib/audit.ts). Never holds secrets or tokens. ---
  auditLog: defineTable({
    ts: v.number(),
    actorId: v.optional(v.id("users")), // absent for system / CLI actions
    actorLabel: v.string(), // name or email at the time (the user may be removed later)
    actorRole: v.optional(ROLE),
    action: v.string(), // see AUDIT_ACTIONS
    severity: v.union(v.literal("info"), v.literal("warn"), v.literal("alert")),
    targetType: v.string(), // content | socialAccount | settings | brand | aiConfig | backup | user | invite | session
    targetId: v.optional(v.string()),
    targetLabel: v.optional(v.string()),
    summary: v.optional(v.string()), // English text (older readers); see summaryKey
    // Structured summary for the UI (lib/auditSummary.ts). Absent on older entries.
    summaryKey: v.optional(v.string()),
    summaryParams: v.optional(v.record(v.string(), v.union(v.string(), v.number()))),
    changes: v.optional(
      v.array(v.object({ field: v.string(), before: v.optional(v.string()), after: v.optional(v.string()) })),
    ),
  })
    .index("by_ts", ["ts"])
    .index("by_actor_ts", ["actorId", "ts"])
    .index("by_action_ts", ["action", "ts"])
    .index("by_severity_ts", ["severity", "ts"]),

  // --- Per-user AI rate limiting: one row per accepted request (see lib/rateLimit.ts) ---
  rateLimits: defineTable({
    userId: v.id("users"),
    bucket: v.string(),
    ts: v.number(),
  }).index("by_user_bucket_ts", ["userId", "bucket", "ts"]),

  // --- Failed signup secrets (wrong setup key or invite code), site-wide, in
  // a fixed one-hour window (lib/signupGuard.ts). One row per scope. ---
  signupAttempts: defineTable({
    scope: v.string(),
    windowStart: v.number(),
    failures: v.number(),
  }).index("by_scope", ["scope"]),

  // --- AI usage per user, bucket and UTC day (lib/aiUsage.ts). Counts only, no prompts. ---
  aiUsage: defineTable({
    day: v.number(), // YYYYMMDD (UTC)
    userId: v.id("users"),
    bucket: v.string(), // chat | generate | reindex (lib/rateLimit.ts buckets)
    requests: v.number(), // accepted by the rate limiter
    inputTokens: v.optional(v.number()), // reported by the model on success
    outputTokens: v.optional(v.number()),
  })
    .index("by_day", ["day"])
    .index("by_user_bucket_day", ["userId", "bucket", "day"]),

  // --- Public site analytics (convex/siteAnalytics.ts, lib/siteAnalytics.ts) ---
  // First-party, cookie-free: a random per-tab/per-day session id, the path,
  // the referrer host and a coarse device class. No IP, no user agent.
  // Raw events are kept 90 days; the daily rollups are kept.
  siteEvents: defineTable({
    ts: v.number(),
    day: v.number(), // YYYYMMDD (UTC)
    sessionId: v.string(),
    type: v.union(v.literal("pageview"), v.literal("cta")),
    path: v.string(),
    referrerHost: v.optional(v.string()),
    device: v.optional(v.union(v.literal("mobile"), v.literal("tablet"), v.literal("desktop"))),
    cta: v.optional(v.string()),
  })
    .index("by_ts", ["ts"])
    .index("by_session_ts", ["sessionId", "ts"]),
  // One row per session per day: the rate-limit counter and "first seen".
  // Deleted after two days.
  siteSessions: defineTable({
    day: v.number(),
    sessionId: v.string(),
    events: v.number(),
    minuteStart: v.number(),
    minuteCount: v.number(),
  }).index("by_day_session", ["day", "sessionId"]),
  // Daily and page counters are split into shards (lib/siteAnalytics.ts
  // shardOf) so concurrent page views rarely write the same row; a report adds
  // a day's rows up. Rows from before sharding have no `shard`.
  siteDaily: defineTable({
    day: v.number(),
    shard: v.optional(v.number()),
    events: v.number(), // everything recorded
    views: v.number(),
    sessions: v.number(),
    ctaClicks: v.number(),
    mobile: v.number(), // sessions per device class
    tablet: v.number(),
    desktop: v.number(),
    ctas: v.record(v.string(), v.number()), // clicks per CTA id
    referrerHosts: v.number(), // host rows this shard added to siteDailyReferrers (capped)
  })
    .index("by_day", ["day"])
    .index("by_day_shard", ["day", "shard"]),
  siteDailyPages: defineTable({
    day: v.number(),
    path: v.string(),
    shard: v.optional(v.number()),
    views: v.number(),
  })
    .index("by_day_path", ["day", "path"])
    .index("by_day_path_shard", ["day", "path", "shard"]),
  // Site-wide limits per UTC hour and shard (events, new sessions per minute,
  // new referrer hosts). Deleted after two days.
  siteHourly: defineTable({
    hour: v.number(), // hours since the epoch
    shard: v.number(),
    events: v.number(),
    minuteStart: v.number(),
    minuteNewSessions: v.number(),
    newReferrers: v.number(),
  }).index("by_hour_shard", ["hour", "shard"]),
  // Sessions by the referrer host they arrived with.
  siteDailyReferrers: defineTable({
    day: v.number(),
    host: v.string(),
    sessions: v.number(),
  }).index("by_day_host", ["day", "host"]),

  // --- Outgoing webhooks (convex/webhooks.ts, lib/webhooks.ts) ---
  webhookEndpoints: defineTable({
    url: v.string(),
    description: v.string(),
    events: v.array(v.string()), // lib/webhooks.ts WEBHOOK_EVENTS
    active: v.boolean(),
    // Signing secret, encrypted with TOKEN_ENCRYPTION_KEY (lib/tokenCrypto.ts).
    // Shown once on create and on rotate; only the hint is returned later.
    secretEncrypted: v.string(),
    secretHint: v.string(),
    createdBy: v.id("users"),
    createdAt: v.number(),
    consecutiveFailures: v.number(), // failed attempts in a row; 0 after a success
    lastAttemptAt: v.optional(v.number()),
    lastSuccessAt: v.optional(v.number()),
    // Set when Cadence turned the endpoint off after too many failures in a
    // row (lib/webhooks.ts AUTO_PAUSE_AFTER); cleared when it is turned on.
    pausedAt: v.optional(v.number()),
    pausedReason: v.optional(v.string()),
  }).index("by_active", ["active"]),
  // One row per event per endpoint; kept 30 days. `body` is the exact JSON
  // sent (no secrets: allow-listed fields, redacted, capped at 64 KB).
  webhookDeliveries: defineTable({
    endpointId: v.id("webhookEndpoints"),
    event: v.string(),
    eventId: v.string(),
    summary: v.optional(v.string()),
    body: v.string(),
    status: v.union(v.literal("pending"), v.literal("delivered"), v.literal("failed"), v.literal("retrying")),
    attempts: v.number(),
    httpStatus: v.optional(v.number()),
    durationMs: v.optional(v.number()),
    error: v.optional(v.string()),
    responseSnippet: v.optional(v.string()), // no longer written: reply bodies are not kept
    nextAttemptAt: v.optional(v.number()),
    lastAttemptAt: v.optional(v.number()),
    test: v.optional(v.boolean()), // "Send test": one attempt, no retries
    redeliveryOf: v.optional(v.id("webhookDeliveries")),
    ts: v.number(),
  })
    .index("by_ts", ["ts"])
    .index("by_endpoint_ts", ["endpointId", "ts"]),

  // --- Copilot chat history (internal assistant) ---
  copilotSessions: defineTable({
    title: v.string(),
    startedAt: v.number(),
  }).index("by_startedAt", ["startedAt"]),

  copilotMessages: defineTable({
    sessionId: v.id("copilotSessions"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    // retrieved chunk ids that grounded an assistant reply (for citations).
    sources: v.optional(v.array(v.string())),
    ts: v.number(),
  }).index("by_session_ts", ["sessionId", "ts"]),
});
