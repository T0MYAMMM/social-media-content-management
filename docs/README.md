# Cadence docs

Cadence is a content console for **Instagram and Threads** with an AI copilot
grounded in your own content (RAG). The top-level [`README.md`](../README.md)
has the feature tour and the full local-setup walkthrough; this page is the
short map of how the pieces fit.

## Architecture

- **Next.js 16 console** (`app/`) — a public marketing page at `/` and the admin
  console under `/dashboard/admin/*` (Pulse, Ideation, Studio, Pipeline,
  Calendar, Gallery, Analytics, Inbox, Accounts, Brand, Copilot, Settings).
  Views live in `components/templates/personal-brand/slices/admin/*` (the folder
  name is a legacy path; it holds Cadence's views). `proxy.ts` handles auth routing.
- **Client store** — `components/templates/personal-brand/shared/store.tsx`
  maps Convex rows 1:1 and routes dispatched actions to Convex mutations.
- **Convex backend** (`convex/`) — schema, queries and mutations per domain
  (`content`, `ideas`, `media`, `accounts`, `interactions`, `analytics`,
  `brandProfile`, `settings`, `users`, `backup`, ...). Every function requires
  an admin via `convex/lib/auth.ts` (`requireAdmin`).
- **Copilot RAG** (`convex/features/copilot/*`) — embeddings -> indexer ->
  retrieve (vector index `ragChunks` in `convex/schema.ts`) -> chat/generate
  with Claude. Guard rails live in `convex/lib/` (`aiLimits`, `rateLimit`,
  `promptContext`, `embeddingProvider`).
- **Integrations** (`convex/features/integrations/*`) — all key-guarded; with no
  key set they return a "not configured" notice and the seeded sample data
  keeps the app usable.

## Integrations status

| Integration | Code | Needs |
|-------------|------|-------|
| Instagram (Meta Graph) | `instagram.ts`, `meta_oauth.ts` | `META_APP_ID`, `META_APP_SECRET`, `IG_ACCESS_TOKEN` |
| Threads | `threads.ts` | `THREADS_APP_ID`, `THREADS_APP_SECRET`, `THREADS_ACCESS_TOKEN` |
| Google Photos / Drive | `google_photos.ts`, `google_drive.ts` | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_PHOTOS_ACCESS_TOKEN` |
| Copilot / ideas | `features/copilot/*` | `ANTHROPIC_API_KEY` + `OPENAI_API_KEY` or `VOYAGE_API_KEY` |
| Unsplash picker | image picker | `UNSPLASH_ACCESS_KEY` |

Admin Panel -> Integrations shows which of these are configured at runtime.

## Run it

```bash
npm install --legacy-peer-deps
cp .env.example .env.local     # NEXT_PUBLIC_CONVEX_URL is filled by convex dev
npx convex dev                 # provisions/links a Convex deployment
npm run dev                    # http://localhost:3200
```

Scripts: `npm run typecheck`, `npm run lint`, `npm run build`, `npm run smoke`.
The first account to sign up at `/dashboard/admin` becomes owner (gated by
`ADMIN_SIGNUP_KEY`). The README also documents running against an anonymous
local Convex backend with no account.

## Environment variables

See [`.env.example`](../.env.example) for the annotated list. Summary:

- **Next.js / Vercel:** `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOY_KEY`,
  `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, optional `NEXT_PUBLIC_DEMO`,
  `NEXT_PUBLIC_CLONE_URL`.
- **Convex deployment (set with `npx convex env set`):** auth (`JWKS`,
  `JWT_PRIVATE_KEY`, `SITE_URL`, `ADMIN_SIGNUP_KEY`, optional `ADMIN_EMAIL` /
  `ADMIN_PASSWORD`, optional OAuth `AUTH_*`), AI and integration keys from the
  table above, and optional `VERCEL_DEPLOY_HOOK_URL`.

## Legacy

[`_template-legacy/`](_template-legacy/) holds docs inherited from the
"Personal Brand OS" template (Indonesian user guide, AI setup prompt, core
adoption notes). They do not describe Cadence and are kept for reference only.
