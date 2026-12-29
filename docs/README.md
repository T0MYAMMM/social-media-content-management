# Cadence docs

Cadence is a content console for **Instagram and Threads** with an AI copilot
grounded in your own content (RAG). The top-level [`README.md`](../README.md)
has the feature tour and the full local-setup walkthrough; this page is the
short map of how the pieces fit.

## Architecture

- **Next.js 16 console** (`app/`) — a public marketing page at `/` and the admin
  console under `/dashboard/admin/*` (Pulse, Ideation, Studio, Pipeline,
  Calendar, Gallery, Analytics, Inbox, Brand, Copilot). Settings
  (`/dashboard/admin/account`, opened from the account menu) holds Account,
  Social accounts, Users & roles, Workspace, Sessions, Notifications and
  Danger zone. The Admin Panel (`/dashboard/admin/admin-panel/*`: Integrations,
  AI Config, Analytics, Audit Log, Webhooks) is for owners and admins.
  Views live in `components/templates/personal-brand/slices/admin/*` (the folder
  name is a legacy path; it holds Cadence's views). `proxy.ts` is the Next 16
  proxy (the former middleware) and is currently a pass-through stub with no
  auth gate.
- **Client store** — `components/templates/personal-brand/shared/store.tsx`
  maps Convex rows 1:1 and routes dispatched actions to Convex mutations.
- **Convex backend** (`convex/`) — schema, queries and mutations per domain
  (`content`, `ideas`, `media`, `accounts`, `interactions`, `analytics`,
  `brandProfile`, `settings`, `users`, `members`, `invites`, `audit`,
  `webhooks`, `siteAnalytics`, `backup`, ...). See "Access rule" below for the
  minimum role each function needs.
- **Copilot RAG** (`convex/features/copilot/*`) — embeddings -> indexer ->
  retrieve (vector index `ragChunks` in `convex/schema.ts`) -> chat/generate
  with Claude. Guard rails live in `convex/lib/` (`aiLimits`, `rateLimit`,
  `promptContext`, `embeddingProvider`).
- **Integrations** (`convex/features/integrations/*`) — all key-guarded; with no
  key set they return a "not configured" notice and the seeded sample data
  keeps the app usable. Instagram and Threads accounts are connected through
  OAuth from the console (Settings -> Social accounts -> Connect, admin+); the token is stored on the
  account record. Platform HTTP code is in plain helpers in `convex/lib/`
  (`instagramApi.ts`, `threadsApi.ts`, `metaOAuth.ts`, `metaGraph.ts`) that take
  `fetch` as a parameter.
- **Release pipeline** — `convex/crons.ts` runs `content.publishDue` every
  5 minutes. The status machine is `convex/lib/publishState.ts`, the pre-flight
  checks are `convex/lib/publishValidate.ts`, and the failure classification
  (ordinary vs. "may already be live") is `convex/lib/publishOutcome.ts`.
  The other two crons are listed under "Crons" below.

### Access rule

Workspace roles are `owner > admin > editor > viewer`, defined with their
permission rules in `convex/lib/roles.ts` (pure helpers, tested in
`tests/roles.test.ts`). Every public (non-internal) query, mutation and action
states its minimum role: `requireRole(ctx, "<role>")` in queries and
mutations, `requireRoleInAction(ctx, "<role>")` in actions
(`convex/lib/auth.ts`). A signed-out caller, a removed member or a caller whose
session was revoked gets "Harus login sebagai admin."; a member below the
minimum gets "Your role does not allow this." The UI hides controls through
`users:currentUser` (`capabilities`), but the server check is the one that
counts. `requireAdmin` (signed in, any role) is deprecated and no longer used
by the public functions.

| Role | Can do |
|------|--------|
| viewer | Read content, ideas, media, inbox, analytics snapshots, brand profile, Copilot chats and the accounts list. Manage their own account: name, password, sessions, notification preferences. |
| editor | Everything a viewer can, plus create, edit, move, schedule, publish and delete content, ideas, media and inbox items; edit the brand profile; use the Copilot (chat, idea generation, reindex); upload files; sync Instagram and Threads; search Drive and Photos. |
| admin | Everything an editor can, plus connect and edit social accounts (OAuth, `accounts:upsert`, `remove`, `setConnected`), integrations status, workspace settings, AI Config (`aiConfig:overview`, `providers`, `usage`, `upsert`), site analytics report, audit log, webhooks, members and invites (below), backup export, sample content and the deploy hook. |
| owner | Everything an admin can, plus backup restore (`backup:importAll`) and ownership transfer. |

Member rules (`convex/members.ts`, `convex/invites.ts`):

- The owner can invite admins, editors and viewers, change the role of any
  non-owner and remove them. Admins can invite, change and remove editors and
  viewers only. Nobody changes their own role, removes themselves or removes
  the owner. Ownership moves only by `members:transferOwnership` (owner only,
  to another member); the old owner becomes an admin.
- Where roles come from: the first account to sign up is the owner; a signup
  with `ADMIN_SIGNUP_KEY` is an editor; an invite sets the invited role. An
  account with no stored role (created before roles existed) resolves as
  owner if it is the earliest user and nobody holds a stored owner role, and
  as editor otherwise.
- The Admin Panel routes use `RequireCapability` (`manageWorkspace`: admin and
  owner); editors and viewers see an explanation.

Signups close once an owner exists, unless `ADMIN_SIGNUP_KEY` is set or the
signup carries a valid invite code (see "Run it").

**Public by design (no sign-in check):**

- `settings:get`: the marketing site reads branding from it. Signed-out callers
  get the row with `ownerName`, `contactEmail` and `onboardedAt` removed; any
  signed-in member gets the full row.
- `setup:status`: onboarding flags (`ownerClaimed`, `seeded`, `onboarded`,
  `signupOpen`, `signupKeyRequired`) that the login form and setup banner
  need before anyone is signed in. Returns no user data.
- `setup:bootstrapAdmin`: creates the owner from `ADMIN_EMAIL` /
  `ADMIN_PASSWORD` on first load. Does nothing when those are unset or a user
  already exists.
- `invites:lookup`: the sign-up form checks an invite code with it and
  pre-fills the email. Returns `{ valid: false }` unless the code matches a
  pending invite; then it returns the invited email, role and expiry. Codes
  longer than 200 characters are not looked up.
- `siteAnalytics:track`: page views and CTA clicks from the marketing site
  (see "Site analytics" below). Always returns `null`.
- `signIn`, `signOut` and `isAuthenticated`, exported from `convex/auth.ts`
  by `@convex-dev/auth`, and the auth HTTP routes it registers in
  `convex/http.ts` (including the JWKS endpoint).

**Same check, softer result:** `users:currentUser` returns `null` when signed
out, and `users:listAdmins` returns `[]` for anyone below admin. They use
`getMember` directly instead of throwing.

Internal functions (`internalQuery` / `internalMutation` / `internalAction`,
e.g. the publish cron, the token reads and `invites:createInternal`) cannot be
called from the browser.

### Invites from the CLI

`invites:createInternal` creates an invite without a signed-in member (for a
fresh deployment, QA or recovery). It is internal, so run it with the Convex
CLI:

```bash
npx convex run invites:createInternal '{"email":"person@example.com","role":"admin"}'
```

`role` is `admin`, `editor` or `viewer`. The result has `code`, `inviteId`,
`email` and `expiresAt`. The code is shown once and only its SHA-256 is
stored. The invite is valid 7 days and is for that email only. Give the person
the code, or a link `https://<your-domain>/login?invite=<code>`. A new invite
for the same email replaces any pending one. From the CLI there is no actor,
so the "only invites the inviter could revoke" rule that applies to members
is not checked.

## Data added in this release

New tables in `convex/schema.ts`:

| Table | Holds |
|-------|-------|
| `users.role` (field, index `by_role`) | The stored role of each member. |
| `invites` | Invite email, role, `tokenHash`, inviter, expiry, accepted and revoked times. |
| `auditLog` | Who did what: action, target, severity, summary key and params, field changes (secret-looking values stored as `[redacted]`). |
| `notificationPrefs` | Per-member in-app alert choices. |
| `signupAttempts` | The site-wide counter of wrong setup keys and invite codes. |
| `aiUsage` | Accepted AI requests and tokens per member, bucket and UTC day. |
| `siteEvents`, `siteSessions`, `siteDaily`, `siteDailyPages`, `siteDailyReferrers`, `siteHourly` | Public site analytics: raw events, per-session counters, daily rollups and hourly limit counters. |
| `webhookEndpoints`, `webhookDeliveries` | Outgoing webhook endpoints (secret stored encrypted) and delivery attempts. |

Paged lists also use additive indexes (for example on `interactions`,
`media` and `ideas`). Deploys are additive.

## Crons

`convex/crons.ts` registers three jobs:

| Name | Schedule | Runs |
|------|----------|------|
| `publish due content` | every 5 minutes | `content.publishDue` |
| `prune site analytics` | daily 03:15 UTC | `siteAnalytics.prune`: deletes raw events older than 90 days and session and hourly limit counters older than two days; daily rollups are kept |
| `prune webhook deliveries` | daily 03:30 UTC | `webhooks.prune`: deletes deliveries older than 30 days |

## Site analytics

The marketing page calls `siteAnalytics:track` on load (page view) and on each
main call to action (`hero`, `pricing`, `integrations`, `final`). It is
first-party: no third-party script, no cookie.

- **Stored:** the path without query string or fragment (lower-cased, 200
  characters at most, only known public paths), the referrer's host name (never
  the full referrer URL), a device class (`mobile`, `tablet` or `desktop`), the
  event type and CTA id, a timestamp and a random session id. The session id
  lives in `sessionStorage`, so it is one per tab and per UTC day, and is not
  linked to a member or a person.
- **Not stored:** IP address, user agent, cookies, cross-day or cross-tab
  identifiers, query strings, and anything from signed-in pages. The
  dashboard, `/login`, `/setup`, `/admin`, `/api` and unknown paths are
  rejected, and the tracker skips bots.
- **Limits:** see the `siteAnalytics.track` limits in
  `convex/lib/siteAnalytics.ts`: per session 20 events a minute and 300 a day;
  site-wide about 4,800 events an hour, 120 new sessions a minute, 24 new
  referrer hosts an hour and 200 a day (a referrer counts once per session, on
  its first page view). Counters are split over 8 shards, so the limits are
  approximate. Anything over a limit is dropped without an error.
- **Report:** `siteAnalytics:overview` (admin+) for 7, 30 or 90 days, shown in
  Admin Panel -> Analytics.

## Integrations status

| Integration | Code (under `convex/`) | Needs |
|-------------|------------------------|-------|
| Instagram (Meta Graph) | `features/integrations/meta_oauth.ts` (connect), `features/integrations/instagram.ts` (sync), `lib/instagramApi.ts`, `lib/metaOAuth.ts`, `lib/metaGraph.ts`; publishing in `content.ts` | `META_APP_ID`, `META_APP_SECRET`, plus an account connected from Accounts (OAuth token stored per account) |
| Threads | `features/integrations/meta_oauth.ts` (connect), `features/integrations/threads.ts` (sync), `lib/threadsApi.ts`, `lib/metaOAuth.ts`, `lib/metaGraph.ts`; publishing in `content.ts` | `THREADS_APP_ID`, `THREADS_APP_SECRET` (a separate Meta app), plus a connected account |
| Token storage | `lib/tokenCrypto.ts`, `lib/accountTokens.ts` | `TOKEN_ENCRYPTION_KEY` (AES-256-GCM; without it tokens are stored as plaintext and a warning is logged) |
| Google Photos / Drive | `features/integrations/google_photos.ts`, `google_drive.ts` | Photos: Picker API with per-user OAuth (`GOOGLE_PHOTOS_CLIENT_ID`, `GOOGLE_PHOTOS_CLIENT_SECRET`, plus `TOKEN_ENCRYPTION_KEY`); tokens sealed in `googleConnections`. Drive: `GOOGLE_DRIVE_ACCESS_TOKEN` |
| Outgoing webhooks | `webhooks.ts`, `lib/webhooks.ts`, `lib/webhookEmit.ts` | `TOKEN_ENCRYPTION_KEY` (signing secrets are encrypted with it); `WEBHOOKS_ALLOW_LOCALHOST` for local testing only |
| Copilot / ideas | `features/copilot/*` | `ANTHROPIC_API_KEY` + `OPENAI_API_KEY` or `VOYAGE_API_KEY` |
| Unsplash picker | `components/image-picker` | Nothing is wired: the picker shows a bundled curated set. No code reads `UNSPLASH_ACCESS_KEY` |

`IG_ACCESS_TOKEN`, `IG_USER_ID` and `THREADS_ACCESS_TOKEN` are legacy fallbacks:
`lib/accountTokens.ts` uses them only for an account that has no stored OAuth
token. New setups should connect accounts through OAuth instead.

Admin Panel -> Integrations shows which of these are configured at runtime
(`features/integrations/status.ts`). Instagram and Threads show as configured
when the app id and secret are set; the flag does not check
`TOKEN_ENCRYPTION_KEY`, the legacy tokens or whether an account is connected.

## Outgoing webhooks

Admins add HTTPS endpoints and pick events: `post.published`, `post.failed`
(final failures only, including interrupted runs and "posted but not
recorded"), `post.scheduled` and `inbox.received`. Events are queued in the
same mutation as the change (`lib/webhookEmit.ts`) and sent by
`webhooks.deliver`.

- **Body:** `{ id, type, createdAt, data }`. Post events carry
  `data.post` (id, title, platform, format, stage, caption, times, permalink,
  platform post id, last error); inbox events carry `data.message`. Fields are
  allow-listed, secret-looking keys are stripped and bodies over 64 KB are cut
  down to ids. No tokens or account data are ever sent.
- **Signature:** header `X-Cadence-Signature: t=<unix seconds>,v1=<hex>`,
  where `v1` is HMAC-SHA256 of `${t}.${body}` with the endpoint's secret.
  Receivers should recompute it over the raw body and reject old timestamps.
  `X-Cadence-Event` and `X-Cadence-Delivery` are also sent. The secret is shown
  once, on create and on rotate; it is stored encrypted with
  `TOKEN_ENCRYPTION_KEY`, so creating an endpoint is refused while that key is
  unset (and changing the key makes existing secrets unreadable: rotate them).
- **Delivery:** 10 s timeout, redirects are not followed (a 3xx, or a reply
  that came through a redirect, is a failure). Only the status code and
  timing are kept; the reply body is never read or stored. Failures are
  retried after 1 min, 5 min, 30 min and 2 h, then marked failed; an endpoint
  shows as unhealthy after 5 failed attempts in a row and is turned off after
  20 (`pausedAt` / `pausedReason` in `webhooks.list`, audited as a system
  toggle; turning it back on clears it). "Send test" makes one attempt and
  does not count toward health; a failed delivery can be sent again.
  Deliveries are deleted after 30 days (daily cron).
- **Event rate limit:** events caused by a member (inbox items, scheduling,
  marking published) are limited to 20 per event type per minute and 200 per
  hour per member; past that the change still happens but no webhook is sent.
  Events from the publish cron are not limited.
- **URL checks:** https on port 443 only; no user name or password; no
  `localhost`, `.local`, `.internal` (and similar) hosts or private, loopback,
  link-local, CGNAT or multicast IP literals, including encoded forms. IPv6
  literals must be global unicast, without the ranges that reach IPv4 (NAT64
  `64:ff9b::/96`, 6to4 `2002::/16`, Teredo, IPv4-compatible `::a.b.c.d`).
  With `WEBHOOKS_ALLOW_LOCALHOST=true` (dev only) `http://localhost` and
  `http://127.0.0.1` on any port are allowed.
- **Limitation:** Convex does not expose the address a host name resolves to,
  so a public name that resolves to a private address (DNS rebinding) can't be
  blocked; the request stays blind because no reply body is kept. Only
  admins can add endpoints, and the audit log records each change by host
  name (paths and query strings, which often hold the receiver's own secret,
  stay out of the log).

## Publishing today

- **Instagram:** a single image post, or a carousel of 2-10 images
  (caption up to 2200 characters, 30 hashtags and 20 mentions). Images must be
  JPEG: uploads of another type are refused before publishing. The type of a
  linked image is not known, so Studio only warns.
- **Threads:** text only, or text with one image (text up to 500 characters
  and 5 different links). Emoji count by their UTF-8 bytes, as Meta counts them.
- These rules live in `convex/lib/postLimits.ts` and
  `convex/lib/publishValidate.ts`. The server checks them when scheduling and
  again when publishing; Studio runs the same code while typing, next to an
  approximate preview.
- **Quota:** Studio shows how many posts the account has used in Meta's window
  (`features/integrations/quota.publishQuota`). The limit comes from the API.
  It only informs; nothing is blocked when it is full or cannot be read.
- **Slides** in Story mode are for planning. Only the caption and the attached
  media are published.
- **Not published yet:** reels and stories. Scheduling one fails the pre-flight
  check ("not supported yet"). Media must resolve to a public image URL.
- The publisher uses the first connected account of the item's platform that has
  a stored token, or else the first connected account of that platform (which
  then needs the legacy env token) (`content.getForPublish`).

Status flow: `ideation | production -> scheduled -> publishing -> published | failed`.
`publishDue` runs every 5 minutes, takes up to 5 due items per run, and claims
each one with a single atomic mutation (`content.claimOne`), so overlapping runs
cannot publish the same item twice.

Failures and retries (`convex/lib/publishState.ts`, `convex/lib/metaGraph.ts`):

- **Retried:** rate limit, platform 5xx, network error before anything was
  created, or a media container not ready after about 60 seconds of polling
  (20 polls, 3 s apart). The item goes back to `scheduled` and is retried after
  5 minutes, then 15 minutes, for at most 3 attempts. After the 3rd failed
  attempt it is `failed`.
- **Not retried:** expired or revoked token, rejected media or caption, failed
  pre-flight check, missing account, or an unknown error. The item is `failed`
  at once with the reason on the item; **Retry** (publish now) restarts at
  attempt 1.
- **Unknown outcome ("may already be live"), never retried automatically:** a
  network error or 5xx on the final publish call, an error that is not a
  platform API error once the platform calls have started, a `publishing`
  claim older than 15 minutes (a run that died, found by `recoverStale` at the
  start of each cron run), or a post the platform accepted but Cadence could
  not record even after retrying the write once (the post id and permalink
  are kept on the item).
  The item is marked `failed` with `failureAmbiguous: true` and a message to
  check the platform.
  - The cron never claims a flagged item (`isDue` returns false).
  - `content.publishNow` refuses it with `needsConfirm: true`, and
    `content.schedule` refuses it, unless called with `confirmAmbiguous: true`.
    The console asks for that confirmation in a dialog (Studio "Publish
    again" / "Reschedule"). A confirmed claim or schedule clears the flag.
  - Manual stage moves are refused except to `published` ("Mark published",
    also confirmed in the console). `unschedule` is refused.
  - `failPublish` and the posted-but-not-recorded path never overwrite an item
    already recorded as `published`.

  This prevents Cadence from re-posting on its own. It cannot detect a
  duplicate if the user confirms a re-publish of a post that did go out.

## Sync

**Sync now** on an account (`features/integrations/instagram.ts`,
`threads.ts`) reads the profile, media and insights, then writes analytics
snapshots and post metrics. Insights reads go through
`metaGraph.fetchInsightRows`:

- Graph error code 100 (no insights for that object) counts as "no data"; that
  object's metrics are recorded as zero.
- Every other error (expired or revoked token, rate limit, missing permission,
  platform error) stops the sync before `analytics.saveSync` and
  `accounts.patchStats` run, so stored metrics are left as they were. The sync
  returns `Instagram sync failed: ...` / `Threads sync failed: ...`.
- A missing insights permission (Graph codes 10 or 200-299) is classified as an
  authorization error, so it now shows as a sync error instead of zero metrics.

## Run it

```bash
npm install --legacy-peer-deps
cp .env.example .env.local     # NEXT_PUBLIC_CONVEX_URL is filled by convex dev
npx convex dev                 # provisions/links a Convex deployment
npm run dev                    # http://localhost:3200 (port set in package.json)
```

`npm run dev` listens on port 3200. Keep the origin consistent wherever it is
configured: `SITE_URL` on the Convex deployment (`@convex-dev/auth` validates
redirect targets against it), and the Meta/Threads redirect URI
`http://localhost:3200/dashboard/admin/oauth/callback`. `.env.example` uses
`SITE_URL=http://localhost:3200`.

Scripts: `npm run typecheck`, `npm run lint`, `npm run build`, `npm run smoke`.
The first account to sign up at `/dashboard/admin` becomes owner; after that
signups close. If `ADMIN_SIGNUP_KEY` is set on the Convex deployment, every
signup, including the first, must supply it, and signups stay open to anyone
who has the key; people who join that way are editors (`convex/auth.ts`).
A signup with a valid invite code (`/login?invite=<code>`, or the code pasted
into the form) works with or without the key and gets the invited role.
`convex/authGuard.ts` checks every signup before the password provider runs:
the invite or key (compared in constant time) first, then whether the email
already has an account, which is refused (sign in instead) without checking
its password. Wrong setup keys and invite codes count toward a site-wide
lockout of 20 per hour (`signupAttempts`). Emails are stored lowercase; sign-in still finds
older mixed-case accounts. The
README also documents running against an anonymous local Convex backend with
no account.

## Environment variables

See [`.env.example`](../.env.example) for the annotated list. Summary:

- **Next.js / Vercel:** `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOY_KEY`,
  optional `NEXT_PUBLIC_DEMO`, `NEXT_PUBLIC_CLONE_URL`. `scripts/setup-auth.mjs`
  also reads `SITE_URL` (falling back to `VERCEL_PROJECT_PRODUCTION_URL` /
  `VERCEL_URL`) at build. `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` is read only by
  Next.js for Server Actions, and Cadence defines none, so it is not needed.
- **Convex deployment (set with `npx convex env set`):**
  - Auth: `JWKS`, `JWT_PRIVATE_KEY` and `SITE_URL`, read by
    `@convex-dev/auth`. `scripts/setup-auth.mjs` sets `JWKS` and
    `JWT_PRIVATE_KEY` (and `SITE_URL`, when it can resolve one) at build when
    `CONVEX_DEPLOY_KEY` is present and `JWT_PRIVATE_KEY` is not set yet; once
    the keys exist it changes nothing. Optional `ADMIN_SIGNUP_KEY` (see "Run
    it") and `ADMIN_EMAIL` / `ADMIN_PASSWORD` (auto-create the owner). Only the
    Password provider is configured in `convex/auth.ts`; there are no GitHub
    or Google sign-in providers.
  - AI: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` or `VOYAGE_API_KEY`.
  - Instagram / Threads: `META_APP_ID`, `META_APP_SECRET`, `THREADS_APP_ID`,
    `THREADS_APP_SECRET`, and `TOKEN_ENCRYPTION_KEY` (generate with
    `openssl rand -base64 32`; losing or changing it makes stored tokens
    unreadable, so the accounts must be reconnected). It also encrypts
    webhook signing secrets, and webhooks cannot be added while it is unset
    (existing secrets must then be rotated).
  - Dev only: `WEBHOOKS_ALLOW_LOCALHOST=true` lets webhooks target
    `http://localhost` and `http://127.0.0.1`. Leave it unset in production.
  - Sandbox only: `META_GRAPH_BASE_URL`, `THREADS_GRAPH_BASE_URL` (point the
    Graph helpers at `scripts/dev/fake-meta.mjs`).
  - Legacy fallback: `IG_ACCESS_TOKEN`, `IG_USER_ID`, `THREADS_ACCESS_TOKEN`.
  - Google and images: `GOOGLE_PHOTOS_CLIENT_ID`, `GOOGLE_PHOTOS_CLIENT_SECRET`, `GOOGLE_DRIVE_ACCESS_TOKEN`
    (see the table above). No code reads `GOOGLE_OAUTH_CLIENT_ID`,
    `GOOGLE_OAUTH_CLIENT_SECRET` or `UNSPLASH_ACCESS_KEY`.
  - Optional `VERCEL_DEPLOY_HOOK_URL` (admin "Rebuild now" button).

## Deploy

`vercel.json` sets the build command to `npm run build:auto`. When
`CONVEX_DEPLOY_KEY` is set it runs `scripts/setup-auth.mjs` and then
`convex deploy --cmd 'next build'`; otherwise it runs a plain `next build`. The
Convex deploy also registers the crons.

### One-time step: welcome backfill

After the first deploy that ships onboarding, run
`npx convex run onboarding:backfillWelcomeSeen` once against that deployment.
It marks the welcome dialog as seen for every existing member, so people who
were already in the workspace are not greeted as newcomers. It is internal,
idempotent and batched (see the CHANGELOG deploy notes).

## Legacy

[`_template-legacy/`](_template-legacy/) holds docs inherited from the
"Personal Brand OS" template (Indonesian user guide, AI setup prompt, core
adoption notes). **They do not describe Cadence.** Their features, paths,
settings and deploy steps may not exist here, so do not follow them for setup or
operations. They are kept for reference only; use this page and the top-level
README instead.
