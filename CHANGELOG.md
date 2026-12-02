# Changelog

All notable changes to Cadence. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Public site tracker.** The marketing page records a page view on load and
  a click on each main call to action (hero, pricing, integrations, closing)
  through `siteAnalytics:track`. The session id is random and lives in
  sessionStorage for one tab and one UTC day; bots are skipped, the dashboard
  is never tracked, and a failed call is ignored.

- **AI configuration data.** `aiConfig:overview` lists the allowed Claude
  models (one list in `convex/lib/aiModels.ts`: Haiku 4.5, the previous
  default, plus Haiku 5.5, Sonnet 5.5, Opus 5.5 and Fable 5.2) and the model
  in effect; `aiConfig:upsert` rejects other models and temperatures outside
  0-1. Chat and idea generation use the chosen model and fall back to Haiku 4.5
  when the stored one is not on the list. For the 5.x models the request drops
  `temperature` (they reject it) and asks for low effort so replies fit the
  existing token caps. `aiConfig:providers` reports whether the Anthropic,
  OpenAI and Voyage keys are set and which embedder is active.
- **AI usage counts.** A new `aiUsage` table counts accepted requests per
  member, bucket (chat, generate, reindex) and UTC day, plus the input and
  output tokens Claude reports. `aiConfig:usage` returns today's and this
  month's numbers with the rate limits. Counting starts with this release.
- **Public site analytics.** `siteAnalytics:track` (public, signed out)
  records page views and call-to-action clicks from the marketing site:
  the path without its query string, the referrer's host, a coarse device
  class and a random per-tab, per-day session id. No cookies, IP or user
  agent. Admin and non-public paths, bad input and anything over the
  per-session or daily limits are dropped. Daily rollups are updated on
  write; `siteAnalytics:overview` (admin+) returns 7, 30 or 90 days of
  views, sessions, views per session, a daily series, top pages and
  referrers, each against the period before. A daily cron deletes raw events
  older than 90 days.
- **Outgoing webhooks.** Admins can add HTTPS endpoints for `post.published`,
  `post.failed`, `post.scheduled` and `inbox.received` (`webhooks:create`,
  `update`, `setActive`, `remove`, `rotateSecret`, `sendTest`, `redeliver`,
  with `list`, `deliveries`, `delivery` and `config` to read). Events are
  signed (`X-Cadence-Signature: t=<ts>,v1=<HMAC-SHA256 of "ts.body">`) and
  retried after 1 min, 5 min, 30 min and 2 h. Signing secrets are encrypted
  with `TOKEN_ENCRYPTION_KEY` and shown only on create and rotate. Private,
  local and credentialed URLs are refused; `WEBHOOKS_ALLOW_LOCALHOST` allows a
  local listener in development. Deliveries are kept 30 days. Changes to
  endpoints are in the audit log.

### Changed

- **AI Config page.** Admin Panel -> AI Config replaces the demo with the
  real settings: the model picker (from the server's allow-list, with tier
  and whether it uses temperature), temperature, retrieval and extra
  instructions, saved through `aiConfig:upsert`. It also shows which provider
  keys are set (status only, with the env var names and the
  `npx convex env set` command) and AI usage today and this month, per member,
  with the rate limits. Settings -> Workspace no longer has its own Copilot
  form (it offered models the server rejects); it links to AI Config.

- **Analytics page.** Admin Panel -> Analytics replaces the demo with the
  public site's real traffic from `siteAnalytics:overview`: page views,
  sessions, views per session and CTA clicks against the previous period, a
  daily views and sessions chart (with a table view), top pages, where
  visitors came from (including direct), the device split and CTA clicks per
  button. The range (7, 30 or 90 days) is kept in the URL.

- **Webhooks page.** Admin Panel -> Webhooks replaces the demo with the real
  endpoints from `webhooks:*`. Endpoints: add (the signing secret is shown
  once, with copy), edit, turn on or off, send a test, rotate the secret and
  delete (with a confirm); failing endpoints are marked with the number of
  failures in a row, and long URLs wrap with a copy button. Recent
  deliveries: filter by endpoint and status, colour-coded status with icons,
  response and timing, details with the body sent and the reply, and send a
  failed delivery again. Signature: the headers, how to verify
  `X-Cadence-Signature`, the replay window, retries, a Node.js example and a
  sample body per event. Without `TOKEN_ENCRYPTION_KEY` the page explains how
  to set it and adding is turned off.

- **Audit log reads the summary key.** Each entry's summary is rendered from
  `summaryKey` and `summaryParams` through the dictionary (plurals included;
  server messages go through the server-message translations). Matching the
  stored English text is kept only as a fallback for entries without a key.

- **Audit entries carry a summary key.** New entries store `summaryKey` and
  `summaryParams` next to the English summary, and `audit:list` returns them
  for every entry (older entries are mapped from their English text), so the
  log renders in the reader's language without matching text. Change field
  names are always keys (`previousOwnerRole`, not "previous owner role"), and
  singleton targets (settings, brand, AI config, backup) no longer store an
  English label.

### Fixed

- **Social accounts explainer by role.** Admins get a link to Admin Panel ->
  Integrations; editors and viewers, who can't open it, are told to ask an
  admin to add or reconnect an account.

- **Shell.** The topbar bell is hidden until something feeds it, and the
  sidebar subtitle under the workspace name no longer says "Admin Panel" to
  every role.

- **Restore checks the whole backup first.** `backup:importAll` validates the
  snapshot (version, known tables, at most 4000 rows, every row against the
  schema) before deleting anything, and names the table and row of a bad row.
  Restored posts, inbox items and media now point at the restored rows
  instead of the ids from the old deployment.
- **Google Drive status.** Admin -> Integrations listed
  `GOOGLE_OAUTH_CLIENT_ID` / `_SECRET` for Drive and reported Drive as
  configured from the client id, but the Drive picker reads
  `GOOGLE_DRIVE_ACCESS_TOKEN` (falling back to `GOOGLE_PHOTOS_ACCESS_TOKEN`).
  The page and the status check now use those tokens.

## [1.0.0] - 2026-12-01

First Cadence release. Cadence started from the "Personal Brand OS" template
(admin console, `/setup` health page, onboarding wizard, JSON backup/restore,
build-time auth key setup); this entry covers the changes made on top of it.
The template's own docs are kept, unmaintained, in `docs/_template-legacy/`.

### Added

- **Instagram and Threads OAuth connect.** Accounts -> Connect opens the Meta
  (Facebook Login) or Threads authorization dialog and completes at
  `/dashboard/admin/oauth/callback`. The code is exchanged for a long-lived
  token, which is stored on the account with its expiry and platform user id.
  Redirect URIs other than the app's callback route are refused. Accounts show
  "Expires in N days" / "Token expired", and disconnecting asks for
  confirmation. Instagram and Threads use separate Meta apps
  (`META_APP_ID` / `META_APP_SECRET`, `THREADS_APP_ID` / `THREADS_APP_SECRET`).
- **Token encryption at rest.** With `TOKEN_ENCRYPTION_KEY` set, account tokens
  are stored as AES-256-GCM ciphertext (`v1:<iv>:<ciphertext>`) and decrypted
  only inside the publish and sync code. Without a key, tokens stay plaintext
  and a one-time warning is logged. Plaintext tokens are encrypted the next time
  they are used or when the account is reconnected. Public queries and backup
  exports never include tokens.
- **Scheduled publishing.** Studio's Release panel schedules an item (with the
  timezone shown) or publishes it now. A Convex cron runs `content.publishDue`
  every 5 minutes and publishes up to 5 due items per run. Supported: Instagram
  single image and 2-10 image carousels, Threads text or text with one image.
  A pre-flight check rejects reels, stories, missing media and over-long
  captions before anything is sent. Pipeline, Calendar and Studio show status
  chips.
- **Retries with backoff.** Rate limits, platform 5xx, network errors before the
  final publish call and media containers that are not ready in time return the
  item to `scheduled` and retry after 5 minutes, then 15 minutes, for at most 3
  attempts. Other errors (expired token, rejected media) fail at once with the
  reason on the item and a Retry button.
- **Handling of publishes that may already be live.** Claiming an item is one
  atomic mutation, so overlapping cron runs cannot both publish it. When the
  outcome is unknown (network error or 5xx on the final publish call, an
  unexpected error after the platform calls started, a run that left the item in
  `publishing` for more than 15 minutes, or a post the platform accepted but
  Cadence could not record), the item is marked failed with `failureAmbiguous`
  and any returned post id and permalink are kept. The cron never picks these
  items up. Studio and Pipeline show a "may already be live" warning; publishing
  again, rescheduling or marking the item published each need an explicit
  confirmation, and other moves are refused.
- **Account sync.** Sync now reads the profile, media and insights and writes
  analytics snapshots and post metrics, idempotent per account and day and per
  post.
- **Copilot RAG.** The copilot answers from a vector index (`ragChunks`) built
  from the user's content and brand profile, using OpenAI (`text-embedding-3-small`)
  or Voyage (`voyage-3`) embeddings and Claude for chat and idea generation.
  AI calls are rate-limited per user (chat, generate and reindex buckets, each
  with a per-minute and per-hour limit), prompts and history are capped, and
  retrieved content is passed to the model in a delimited reference block.
- **fake-meta emulator** (`scripts/dev/fake-meta.mjs`). A local stand-in for
  the Graph and Threads endpoints that publishing and Connect call, with
  failure modes `container`, `publish`, `ratelimit` and `ambiguous` (the post is
  recorded, then the publish call answers HTTP 500).
- `META_GRAPH_BASE_URL` and `THREADS_GRAPH_BASE_URL` (Convex env) override the
  Graph API hosts, for use with fake-meta.
- Vitest test suite (`npm test`) and a CI workflow running typecheck, lint,
  tests and `next build`.

### Changed

- Public Convex functions require a signed-in admin through the shared
  `requireAdmin` helper. The exceptions that are public by design are listed in
  `docs/README.md`.
- Sync no longer writes zeros over stored metrics when an insights read fails.
  Only Graph error code 100 (no insights for that object) is read as "no data";
  authorization, rate-limit and other errors stop the sync before anything is
  written. A missing insights permission now shows as a sync error.
- Studio waits for the save to finish before publishing or scheduling, and
  admin views show the server's error message when an action fails instead of
  reporting success.
- Renamed to Cadence; the dev server runs on port 3200.
- ESLint moved to a flat config (`next lint` was removed in Next.js 16).
- The template's upstream version check is turned off (it pointed at the
  template's repository).

### Fixed

- Convex Auth no longer consumes the `code` parameter of the Meta OAuth
  callback.
- fake-meta ids no longer lose precision above 2^53.
- Items claimed by an overlapping cron run are reported as skipped, not failed.
- Studio and edit saves strip Convex system fields so they pass the upsert
  validators.
- The Pulse greeting is neutral when the brand name is unset; seeding leaves the
  brand name empty instead of a placeholder.
- The dashboard shell renders a single `main` landmark.

### Removed

- Template code Cadence does not use: the `frontend/` slice library (including
  the Notion editor), `packages/cli` slice-contract tooling,
  `convex-templates/personal-brand-os` and the `_shared/crud` views.

### Security

- Upgraded `next` to 16.4.5 (moderate advisories including
  GHSA-mfr8-8qww-v76h), after an earlier bump to 16.4.3. Also upgraded `convex`
  to 1.48.0, `@convex-dev/auth` to 0.0.96 and `@auth/core` to 0.41.3.
- Social account tokens are encrypted at rest (see Added) and never returned to
  the browser.
