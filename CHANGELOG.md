# Changelog

All notable changes to Cadence. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Post preview in Studio.** An approximate Instagram or Threads view of the
  draft, from the account that will publish it: beside the editor on wide
  screens, below it otherwise. Carousels are cropped to the first image, long
  captions fold, and images outside Instagram's shapes are pointed out. It
  says that slides are not published.
- **Checks while typing.** Studio lists what would stop the draft from
  publishing, with the same rules as the server. Drafts can still be saved.
- **Publishing quota.** Studio shows how many posts the account has used and
  may publish in Meta's window, and warns from 80%. It never blocks.

- **Roles.** Every member is an owner, admin, editor or viewer
  (`convex/lib/roles.ts`), and every public Convex function states its
  minimum role on the server. Viewers can read everything they could before
  but cannot create, edit, move, publish or delete; their pages say so, form
  fields are disabled and opening an inbox message does not mark it read.
  Editors work with content, ideas, media, the inbox, the brand profile and
  the Copilot (including syncing accounts and searching Drive and Photos).
  Admins also manage accounts, integrations, workspace settings, AI Config,
  members, invites, webhooks, the audit log, backup export and sample content.
  Only the owner restores a backup or transfers ownership. The Admin Panel is
  for owners and admins; editors and viewers get an explanation instead of
  the tools. Accounts created before roles were stored keep working: the
  earliest user is the owner and everyone else an editor. Signing up with the
  setup key creates an editor. A revoked session or a removed member is
  treated as signed out at once.
- **Members, invites and ownership.** Settings -> Users lists members with
  role, join time and last activity. The owner can make admins and change or
  remove them; admins manage editors and viewers; nobody changes their own
  role or removes the owner. The owner can transfer ownership, which makes the
  old owner an admin. An invite (`invites:create`) is a one-time code for one
  email and a role, valid 7 days, revocable, with only its SHA-256 stored. The
  invitee opens the link (`?invite=CODE`) or pastes the code on the sign-in
  page, the email is locked to the invited address, and the invite sets the
  role. A new invite replaces a pending one for the same email only when the
  inviter could have revoked that one. `invites:createInternal` creates an
  invite from the CLI.
- **Settings area.** The account menu opens Settings
  (`/dashboard/admin/account`) with Account (display name and password
  change), Social accounts, Users & roles (admin+), Workspace (admin+),
  Sessions, Notifications and Danger zone (admin+). Changing the password
  signs out every other session; Sessions lists the active sessions and ends
  one or all others. Notifications stores per-member choices for failed
  publishes, successful publishes, new unread inbox items and expiring
  account tokens (all on by default except successful publishes). The Danger
  zone downloads a backup, adds sample content (admin+) and restores a backup
  (owner only), each after a confirmation. Old routes redirect:
  `/dashboard/admin/accounts` to Social accounts, `settings/team` and
  `admin-panel/users` to Users, `settings/site` and `admin-panel/settings` to
  Workspace, and `settings/ai` to Admin Panel -> AI Config.
- **Audit log.** An admin+ log written in the same mutation as the change:
  content delete, schedule, unschedule, mark published and publish now,
  social account changes, settings, brand and AI config changes (field
  before and after), member, invite and role changes, password and session
  changes, webhook changes and backup restore. Secret-looking fields are
  stored as `[redacted]`. Admin Panel -> Audit Log shows it with action,
  person and severity filters and numbered pages (`audit:list`).
- **Numbered pagination.** A shared page bar (page numbers, previous and next,
  row range, rows per page: 10, 20 or 50, 20 by default; the page, size and
  filters live in the URL) now pages the Inbox, the Gallery and the Studio
  media picker, Ideation (the 20 best-scored ideas per column, then "Show all"
  as a paged list), the Copilot chat history (20 chats per page), the audit
  log and webhook deliveries (the newest 200, paged in the browser). Totals
  are exact up to 1,000. Inbox, Gallery and Ideas no longer load every row
  into the client store. The Pipeline shows the first 20 cards of each
  column with "Show all N" / "Show fewer".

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

- **Google Photos uses the Photos Picker.** Google removed the Library API
  scope Cadence used (`photoslibrary.readonly`) on 2025-03-31, so the old
  search with a server-held `GOOGLE_PHOTOS_ACCESS_TOKEN` stopped working. Each
  member now connects their own Google account (OAuth, scope
  `photospicker.mediaitems.readonly`, tokens sealed with
  `TOKEN_ENCRYPTION_KEY` in the new `googleConnections` table, never in
  backups), picks up to 25 photos in Google Photos and Cadence copies them
  into the gallery (images only, up to 15 MB each, 2048 px on the long side,
  photos imported before are skipped). Set `GOOGLE_PHOTOS_CLIENT_ID` and
  `GOOGLE_PHOTOS_CLIENT_SECRET`; `GOOGLE_PHOTOS_ACCESS_TOKEN` is no longer
  read, and Drive no longer falls back to it. Connect, disconnect and imports
  are in the audit log. Removing a member also revokes their Google access.
- **Gallery delete removes the file.** Deleting an uploaded or imported asset
  also deletes its file from Convex storage.
- **Access rule.** Public Convex functions now call `requireRole` (queries and
  mutations) or `requireRoleInAction` (actions) with a minimum role instead of
  `requireAdmin`, which only checked that someone was signed in. A member
  below the minimum gets "Your role does not allow this." `users:listAdmins`
  returns `[]` for non-admins and `update:triggerDeploy` now throws for them.
  `settings:get` returns the full row to any signed-in member.
- **Theme switch in the top bar.** A top-bar button opens System, Light and
  Dark with a check on the active choice. The account menu keeps the public
  site, language and sign out.
- **KPI tiles.** Pulse, Pipeline and Audience analytics share one tile: icon,
  label, number, a trend pill and a short hint. Pulse tiles that count a stage
  use that stage's colour.
- **Pipeline density.** Columns are at least 14.5rem wide and the board
  scrolls sideways when four do not fit; titles wrap to two lines, dates wrap
  under the stage and failure messages show in full. The sidebar is 15rem wide.
- **Integrations cards.** Each card has the same parts in the same order
  (service mark, name and status, description, keys, actions) and the status
  reads Configured or Not configured. Marks come from `simple-icons`; OpenAI
  and Voyage AI, which it does not include, use a letter.
- **Brand layout.** Do's and don'ts sit side by side above the content pillars.
- **Chart colours.** Light and dark mode each have their own chart colour
  steps, in the same order, so neighbouring series stay apart. The audience
  charts use the chart tokens.
- **Counts.** Inbox chips and the sidebar badge show "99+" past 99
  (`interactions:counts` and `unreadSummary` read 100 rows).
- **Studio and settings forms.** Schedule and Publish now share a row with
  the date field; Workspace and Copilot settings save from a form footer.
- **Languages.** The new pages, errors and server messages are in English and
  Indonesian, including the audit log, webhooks and sign-up refusals. A test
  fails when a `ConvexError` or `*_MESSAGE` string in `convex/` has no
  translation.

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

- **Behaviour changes to know about.** Signing up with an email that already
  has an account is refused with a message and a "Sign in with this email"
  button. After too many wrong setup keys or invite codes, sign-up pauses for
  up to an hour. Emails are stored in lowercase. Webhook URLs on any port
  other than 443 are refused (with `WEBHOOKS_ALLOW_LOCALHOST`,
  `http://localhost` and `http://127.0.0.1` on any port are allowed in
  development). `interactions:list`, `media:list` and `copilot:listSessions`
  remain for older clients; the app uses the paged queries.
- **Dependency.** Added `simple-icons` for the service marks on the
  Integrations page.

### Fixed

- New in Studio opened an existing draft instead of the one it had just
  created, so edits could land in the wrong post.
- Studio counted Threads posts against Instagram's 2,200 characters. The
  counter now follows the platform, and Threads emoji count by their UTF-8
  bytes, as Meta counts them.
- Captions with more than 30 hashtags or 20 mentions (Instagram), texts with
  more than 5 links (Threads) and uploads that are not JPEG (Instagram) are
  refused before publishing. **Posts already scheduled that break these rules
  now fail with that reason.**
- Gallery uploads keep their stored file id, so the file type is known and
  deleting the asset deletes the file. Restoring a backup from another
  deployment drops file ids that do not exist there.
- **Instagram Connect with a business-owned Page.** When `/me/accounts` lists
  no Page (a Page owned through a Meta Business portfolio is missing there
  without `business_management`, which Cadence does not request), Connect now
  finds the Instagram account from the Pages and Instagram accounts the user
  picked in the Meta dialog (the token's granular scopes from `debug_token`).
  Connect also checks `/me/permissions` and stops with a clear message when
  reading or publishing to Instagram was declined, and the Instagram dialog
  asks again for declined permissions (`auth_type=rerequest`). The "nothing
  shared" and "Page has no Instagram linked" cases now have separate,
  translated messages. `scripts/dev/fake-meta.mjs` has a `noaccounts` mode
  that empties `/me/accounts` to exercise this path.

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

- **Double mount.** Every page was unmounted and mounted again on load
  because the auth provider was added above the page after mount. It is now
  rendered on the server too, so the page mounts once.
- **Sessions.** `account:sessions` lists the newest active sessions and leaves
  out expired ones.
- **Member removal.** Removing a member also deletes their failed sign-in
  counters and notification preferences.
- **Analytics change column.** The change column uses text tokens so it reads
  in dark mode.
- **Usage cards.** AI Config usage cards stay inside the page on phones.

### Security

- **Sign-up password guessing.** A sign-up for an existing email made
  `@convex-dev/auth` check the password without the sign-in rate limit and
  sign the caller in on a match. `convex/authGuard.ts` now decides every
  sign-up first and refuses an existing email without checking any password.
  Someone without a key or invite gets the same answer for new and existing
  emails.
- **Setup key and invite lockout.** Wrong setup keys and invite codes count
  together toward a site-wide lockout of 20 per hour (`signupAttempts`). The
  setup key is compared in constant time.
- **Emails are case-insensitive.** Emails are stored trimmed and lowercase;
  sign-in, sign-up de-duplication, invite checks and the `ADMIN_EMAIL`
  bootstrap match older mixed-case accounts too.
- **Accounts and content upserts.** `accounts:upsert` ignores `connected`
  (only OAuth and `setConnected` change it), so an editor cannot mark an
  account connected. `content:upsert` creates items as drafts only and drops
  `scheduledAt`, `publishedAt` and `externalId` on create, so the release
  checks cannot be skipped.
- **Public analytics limits.** `siteAnalytics:track` limits are per UTC hour
  (events, new referrer hosts) and per minute (new sessions), with counters
  split over 8 shards, so one burst cannot use up the day.
- **Webhook SSRF hardening.** Delivery never reads or stores the reply body
  and treats a redirect as a failure. URLs must be https on port 443 with no
  credentials, and IPv6 literals must be global unicast without the ranges
  that tunnel to IPv4 (NAT64, 6to4, Teredo, IPv4-compatible). Member-caused
  events are rate limited and an endpoint is turned off after 20 failed
  attempts in a row.
- **Backup restore.** `backup:importAll` is owner-only.

### Deploy notes

- **Welcome backfill (one time).** The welcome dialog greets invited members
  who have not seen it (`onboardingProgress.welcomeSeenAt`). Members who joined
  before it shipped have no such row, so right after the first deploy that
  includes onboarding, mark them as having seen it:

  ```bash
  npx convex run onboarding:backfillWelcomeSeen
  ```

  It is an internal mutation and idempotent: it sets `welcomeSeenAt` only where
  it is missing, works through users 100 at a time (scheduling itself for the
  next batch) and skips anyone who signs up after the run starts. Running it
  again changes nothing.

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
