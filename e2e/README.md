# E2E smoke tests (Playwright)

Local-only smoke flows for onboarding: the getting-started card, the welcome
dialog, product tours (desktop and 390x844), and the Indonesian locale.
There is no CI job and no `webServer`: start the app yourself first.

## Prerequisites

- `npm run dev` (Next on http://localhost:3200) and `npx convex dev` running.
- QA accounts that already exist on that deployment, one per role, with emails on
  the `@cadence.local` domain.
- `npx playwright install chromium` (once).

## Environment variables

Names only; never commit values.

| Variable | Meaning |
|---|---|
| `E2E_BASE_URL` | App URL (default `http://localhost:3200`) |
| `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` | An admin (or owner) QA account |
| `E2E_EDITOR_EMAIL`, `E2E_EDITOR_PASSWORD` | An editor QA account (reserved for future flows) |
| `E2E_VIEWER_EMAIL`, `E2E_VIEWER_PASSWORD` | A viewer QA account |

A flow is skipped when its role's variables are missing.

## Run

```bash
set -a; . ./path/to/untracked-e2e.env; set +a
npm run test:e2e
```

## State reset

Flows start and end by clearing the QA account's onboarding row with the internal
Convex mutation `e2eSupport:resetOnboarding` (`convex/e2eSupport.ts`). It cannot be
called from a browser and refuses any email outside `@cadence.local`. The Convex
deployment comes from `.env.local`, as for `npx convex run`.

Flows run one at a time (they share the QA accounts). Reports go to
`playwright-report/` and `test-results/` (git-ignored).
