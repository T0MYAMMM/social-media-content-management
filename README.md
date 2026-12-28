# Cadence — Social Content OS

**Run your whole content rhythm — from spark to published.** Cadence is an
end-to-end content management platform for **Instagram & Threads**: ideation →
production → release, with an **AI copilot** that learns your brand voice.

Built on **Next.js 16 (App Router) · React 19 · Convex · Tailwind 4 · shadcn**.

---

## What's inside

**Marketing site** (`/`) — a product landing page.

**Admin console** (`/dashboard/admin`):
- **Pulse** — today's view: due, drafts, top movers, account health.
- **Ideation** — idea board (spark → exploring → approved → archived); promote to Studio.
- **Studio** — compose a sketch or a multi-slide story; caption, media, platform, format.
- **Pipeline** — drag content across stages (Ideation → Production → Scheduled → Published).
- **Calendar** — scheduled & published content on a month grid + timeline.
- **Gallery** — media from upload · Google Photos · Drive · URL · Unsplash.
- **Analytics** — growth, reach, engagement, top content (recharts).
- **Inbox** — comments / mentions / replies / DMs across accounts.
- **Brand Profile** — voice, pillars, audience, goals — the spine of the copilot.
- **Copilot** — a RAG chatbot grounded in your content + brand profile (OpenAI/Voyage embeddings
  + Convex vector search + Claude).
- **Admin Panel** (owners and admins): Integrations, AI Config, Analytics (public-site traffic),
  Audit Log, Webhooks.
- **Settings** (account menu): your account, password and sessions, notifications, Instagram +
  Threads accounts, and for admins users, roles and invites, the workspace, and backups.

**Roles.** Every member is an owner, admin, editor or viewer, and the server checks the role on
every call (see "Access rule" in [`docs/README.md`](docs/README.md)). Viewers read only; editors
work with content and the copilot; admins also manage accounts, settings, members and webhooks;
only the owner restores a backup or transfers ownership. The first signup is the owner; more
people join with an invite from Settings -> Users.

---

## Local development

```bash
npm install --legacy-peer-deps
cp .env.example .env.local            # set NEXT_PUBLIC_CONVEX_URL after the next step
npx convex dev                        # logs in, provisions a Convex deployment, generates types
npm run dev                           # http://localhost:3200 (port set in package.json)
```

`npm run dev` listens on port 3200, so open `http://localhost:3200`. `SITE_URL` on the Convex
deployment should be the same origin (`http://localhost:3200`, as in `.env.example`), and the
Meta/Threads redirect URI must use it too (see "Publishing" below).

First run: open `/dashboard/admin`, **claim owner** (first signup = owner), then seed sample
data from the setup banner (or run `npx convex run seed:run` for a full reset-and-seed).

## Keys (all optional, set on the **Convex** deployment, never `NEXT_PUBLIC_`)

The app runs on realistic seeded data until you add these — every integration degrades
gracefully and shows a "not configured" notice instead of crashing.

| Key | Enables |
|-----|---------|
| `ANTHROPIC_API_KEY` | Copilot chat + AI idea generation |
| `OPENAI_API_KEY` | RAG retrieval (embeddings, `text-embedding-3-small` @ 1024-dim). Preferred when both are set |
| `VOYAGE_API_KEY` | RAG retrieval fallback (embeddings, `voyage-3`, 1024-dim) — used only if `OPENAI_API_KEY` is unset |
| `META_APP_ID` / `META_APP_SECRET` | Instagram: OAuth connect, publishing, sync (see "Publishing" below) |
| `THREADS_APP_ID` / `THREADS_APP_SECRET` | Threads: OAuth connect, publishing, sync (a separate Meta app) |
| `TOKEN_ENCRYPTION_KEY` | Encrypts stored Instagram/Threads tokens and webhook signing secrets at rest (AES-256-GCM). Generate with `openssl rand -base64 32`. Webhooks can't be added without it |
| `WEBHOOKS_ALLOW_LOCALHOST` | Dev only: `true` lets webhooks target `http://localhost` and `http://127.0.0.1` for testing against a local listener. Leave unset in production |
| `IG_ACCESS_TOKEN` / `IG_USER_ID` / `THREADS_ACCESS_TOKEN` | Legacy fallback only, used when an account has no OAuth token |
| `GOOGLE_PHOTOS_CLIENT_ID` / `GOOGLE_PHOTOS_CLIENT_SECRET` | Google Photos Picker: OAuth client; each member connects their own Google account and picked photos are copied into the gallery. Register `<origin>/dashboard/admin/oauth/callback` as a redirect URI. Needs `TOKEN_ENCRYPTION_KEY` |
| `GOOGLE_DRIVE_ACCESS_TOKEN` | Google Drive image search (server-held token, scope `drive.readonly`) |
| `UNSPLASH_ACCESS_KEY` | Not read by any code yet: the media picker shows a bundled curated Unsplash set |

Set one with: `npx convex env set ANTHROPIC_API_KEY sk-...`

Then in the console: **Admin Panel → Integrations** shows what's connected, and **Copilot →
Reindex knowledge** builds the RAG index over your content.

## Publishing to Instagram & Threads

Scheduled content is published automatically. A Convex cron (`convex/crons.ts`) runs every
5 minutes and publishes everything that is due.

Content status: `draft (ideation/production) → scheduled → publishing → published | failed`.
Failures that look temporary (rate limit, platform 5xx, container not ready) retry with backoff
(5 min, then 15 min) up to 3 attempts; anything else (expired token, rejected media) fails at once
with the reason shown on the item and a **Retry** button.

Claiming an item is one atomic mutation, so two overlapping cron runs cannot both publish the same
item. When Cadence cannot tell whether a post went out, the item is marked `failed` and flagged as
"may already be live" (`failureAmbiguous` on the item). That happens on a network error or 5xx on
the final publish call, an unexpected error after the platform calls started, a run that died and
left the item in `publishing` for more than 15 minutes, or a post the platform accepted but Cadence
could not record (the post id and permalink are kept on the item). The cron never picks up a flagged
item. In the console it can be marked published, or published again or rescheduled only after an
explicit confirmation; other moves are refused. This stops Cadence from re-posting on its own. It
does not detect a duplicate if someone confirms a re-publish of a post that did go out, so check the
account on the platform before confirming.

Supported: Instagram single image and carousel (2-10 JPEG images); Threads text or one image.
Reels and stories are not published yet. Media must be reachable at a public URL (gallery uploads
and Unsplash/URL assets are).

### What the owner must configure to go live

1. **Instagram** needs an Instagram Business or Creator account linked to a Facebook Page.
   Create a Meta app (type Business) and add the *Facebook Login* product.
2. **Instagram permissions** (request in App Review for Live mode; in Development mode they work for app
   roles): `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`,
   `instagram_manage_comments`, `pages_show_list`, `pages_read_engagement`. These are the scopes
   Connect requests (`IG_SCOPES` in `convex/lib/metaOAuth.ts`); Cadence does not request
   `business_management`. `instagram_basic` and `instagram_content_publish` must be allowed, or
   Connect stops and asks the user to try again. In the Meta dialog the user must pick their Page
   and Instagram account: a Page owned through a Meta Business portfolio is found from that choice.
3. **Threads** is a separate app: create a Meta app with the *Threads API* use case. Permissions:
   `threads_basic`, `threads_content_publish`, `threads_manage_insights`, `threads_read_replies`.
   Add the account as a Threads tester while the app is in Development mode.
4. **Redirect URI** to whitelist in *both* apps (Facebook Login > Valid OAuth Redirect URIs, and the Threads
   app's redirect callback URLs), exactly:
   `https://<your-domain>/dashboard/admin/oauth/callback`
   (local dev: `http://localhost:3200/dashboard/admin/oauth/callback`; Meta requires HTTPS for Live apps).
5. **Convex env** (never `NEXT_PUBLIC_`):
   `npx convex env set META_APP_ID ...`, `META_APP_SECRET`, `THREADS_APP_ID`, `THREADS_APP_SECRET`.
6. In the console: **Settings -> Social accounts** -> add the profile -> **Connect**. The long-lived token (about 60 days) is stored
   on the account record server-side (encrypted with `TOKEN_ENCRYPTION_KEY` when set, see below) and is never returned to the browser (public queries and backups are
   redacted). Accounts show "Expires in N days" / "Token expired"; press **Reconnect** before it lapses.
7. Deploy (`npx convex dev` / `convex deploy`) so the schema change and the cron are registered.

**Token encryption at rest.** Generate a key and set it on the Convex deployment:
`npx convex env set TOKEN_ENCRYPTION_KEY "$(openssl rand -base64 32)"`. Tokens are then stored as
`v1:<iv>:<ciphertext>` (AES-256-GCM) and decrypted only inside the internal publish/sync code. Without a key
the app keeps working with plaintext tokens and logs a one-time warning. Existing plaintext tokens are
encrypted the next time they are used (publish or sync) or when the account is reconnected. If you lose or
change the key, stored tokens become unreadable and the accounts must be reconnected.

Then open an item in **Studio**, attach media, pick a time under **Release** (the timezone is shown next to
the picker) and **Schedule**, or **Publish now**. **Sync now** on an account writes real analytics
snapshots and post metrics (idempotent per account/day and per post).

Sync errors: on an insights read, only Graph error code 100 (the object has no insights for those
metrics) is treated as "no data" and recorded as zero for that object. Any other error (expired or
revoked token, rate limit, missing permission, platform error) stops the sync before anything is
written, so stored metrics are kept, and Sync now reports "Instagram sync failed: ..." or "Threads
sync failed: ...". A missing insights permission such as `instagram_manage_insights` therefore shows
up as a sync error, not as zero metrics.

`META_GRAPH_BASE_URL` and `THREADS_GRAPH_BASE_URL` (Convex env, optional) override the Graph API hosts for sandbox/testing; see `scripts/dev/fake-meta.mjs`.

### Testing publishing without a Meta app

`node scripts/dev/fake-meta.mjs` starts a tiny emulator (default `http://127.0.0.1:4010`) of the exact
endpoints the publish helpers call: Instagram create container, container status polling, `media_publish`,
permalink; Threads create container, `threads_publish`, permalink; the publishing quota of both; plus the
OAuth token exchange used by Connect. Point a (local/dev) deployment at it:

```bash
npx convex env set META_GRAPH_BASE_URL    http://127.0.0.1:4010/v23.0
npx convex env set THREADS_GRAPH_BASE_URL http://127.0.0.1:4010/v1.0
```

Failure switch: `FAKE_META_FAIL=container|publish|ratelimit|ambiguous|quota node scripts/dev/fake-meta.mjs`, or at
runtime `curl -X POST 'http://127.0.0.1:4010/__fail?mode=publish'` (`mode=none` clears). `container` = media
container ends in ERROR, `publish` = publish call rejected (HTTP 400), `ratelimit` = Graph error 4 on container
creation (retryable, exercises the backoff), `ambiguous` = `media_publish` / `threads_publish` records the post
and then answers HTTP 500, so the item is flagged "may already be live" and is not retried, `quota` = the quota reads fail while publishing
still works. `GET /__state`
lists what was "published". Remove the two env vars to go back to the real hosts. Other env:
`FAKE_META_PORT`, `FAKE_META_HOST`, `FAKE_META_POLLS` (IN_PROGRESS polls before FINISHED, default 1),
`FAKE_META_IG_VERSION` / `FAKE_META_THREADS_VERSION` (path versions, default `v23.0` / `v1.0`),
`FAKE_META_IG_QUOTA` / `FAKE_META_THREADS_QUOTA` (posts allowed per 24 hours, default 50 / 250).

Tests: `npm test` (vitest; publish helpers with mocked `fetch`, status machine, publish-outcome
classification, sync error handling, token encryption and redaction, the fake-meta emulator).

## Architecture notes

- Server-authoritative data in Convex; the frontend store (`components/templates/.../shared/store.tsx`)
  maps each Convex row 1:1 and routes dispatched actions to mutations.
- RAG: `convex/features/copilot/*` (embeddings → indexer → retrieve → chat) over the
  `ragChunks` vector index in `convex/schema.ts`.
- Integrations: `convex/features/integrations/*` — all key-guarded. Platform HTTP code lives in plain
  helpers (`convex/lib/instagramApi.ts`, `threadsApi.ts`, `metaOAuth.ts`, `metaGraph.ts`) that take `fetch`
  as a parameter; the release status machine is `convex/lib/publishState.ts`.
- Convex `_generated/` is committed and hand-maintained for offline typecheck; `npx convex dev`
  regenerates it identically.

---

## Run it live locally with NO Convex account (what's running now)

Cadence works against an **anonymous local Convex backend** — no login, no cloud:

```bash
# 1. Start the local Convex backend (writes NEXT_PUBLIC_CONVEX_URL into .env.local)
CONVEX_AGENT_MODE=anonymous npx convex dev --typecheck disable

# 2. One-time: provision auth signing keys on the local deployment
#    (generates RS256 JWT keys the way @convex-dev/auth expects)
node -e "import('jose').then(async j=>{const {execFileSync}=await import('node:child_process');const k=await j.generateKeyPair('RS256',{extractable:true});const pk=(await j.exportPKCS8(k.privateKey)).trimEnd().replace(/\n/g,' ');const jwks=JSON.stringify({keys:[{use:'sig',...await j.exportJWK(k.publicKey)}]});const e={...process.env,CONVEX_AGENT_MODE:'anonymous'};execFileSync('npx',['convex','env','set',`JWT_PRIVATE_KEY=${pk}`],{stdio:'inherit',env:e});execFileSync('npx',['convex','env','set',`JWKS=${jwks}`],{stdio:'inherit',env:e});execFileSync('npx',['convex','env','set','SITE_URL=http://localhost:3200'],{stdio:'inherit',env:e});})"

# 3. Seed realistic sample data
CONVEX_AGENT_MODE=anonymous npx convex run seed:run

# 4. Start Next.js
npm run dev   # http://localhost:3200
```

Open `http://localhost:3200/dashboard/admin` → sign up (the first account becomes
owner) → the onboarding wizard captures your brand profile → the console loads with
sample data. To enable the AI copilot, set keys on the local deployment, e.g.:

```bash
CONVEX_AGENT_MODE=anonymous npx convex env set ANTHROPIC_API_KEY sk-ant-...
CONVEX_AGENT_MODE=anonymous npx convex env set OPENAI_API_KEY sk-...   # or VOYAGE_API_KEY pa-...
```
