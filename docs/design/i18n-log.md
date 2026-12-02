# i18n log: English and Bahasa Indonesia

Owner decision: "Bahasa Indonesia dan Inggris terpisah". The UI now ships in two complete languages, English (`en`) and Indonesian (`id`), with a switch. This closes QA finding #19 (mixed language) in `qa-port.md`.

Branch: `feat/i18n-en-id`, cut from `feat/seed-to-bloom-theme` with `fix/public-landing-admin-queries` merged first.

## Approach

No library. A small typed dictionary, as the brief asked. next-intl was not needed: the app has no locale routes, almost every screen is a Client Component on Convex, and plain object access gives type-checked keys for free.

| Piece | File | What it does |
|---|---|---|
| Source of truth | `lib/i18n/en.ts` | Nested object of strings. `Dictionary = typeof en`. |
| Indonesian | `lib/i18n/id.ts` | `export const id: Dictionary`, so a missing or extra key is a type error. |
| Locale rules | `lib/i18n/config.ts` | `resolveLocale({ cookie, acceptLanguage })`: valid `cadence-locale` cookie wins, then the first supported language in Accept-Language by q-value (`id`/`in` → Indonesian, `en` → English), then English. Also `readBrowserLocale()` for the global error page. |
| Server helper | `lib/i18n/server.ts` | `getLocale()` / `getDictionary()` from `cookies()` + `headers()`. Used by the root layout, metadata and `not-found`. |
| Client | `lib/i18n/provider.tsx` | `I18nProvider` (mounted in `app/layout.tsx`), `useT()` and `useI18n()` (locale, dictionary, formatter, `setLocale`). Without a provider it falls back to English, so isolated renders and unit tests keep working. |
| Switch | `lib/i18n/actions.ts` | Server Action that sets the cookie (1 year, `lax`, path `/`), then the client calls `router.refresh()`. |
| Formatting | `lib/i18n/format.ts` | `fmt("{name}")` placeholders, plural pairs via `Intl.PluralRules`, and `Intl` date, time, number, compact, percent and relative-time formatters bound to `en` / `id-ID`. No hand-built month or weekday names remain (the Calendar's month and weekday arrays are gone). |
| Rich text | `lib/i18n/rich.tsx` | Fills placeholders with React nodes (bold words, links, code) so whole sentences stay in the dictionary. |
| Server messages | `lib/i18n/server-messages.ts` | Maps the fixed texts Convex sends (ConvexError strings, publish failures, sync notices, including the three Indonesian ones such as "Harus login sebagai admin.") to dictionary keys, with named-group regexes for the patterned ones. Unknown text (for example a raw Meta API error) passes through unchanged. Convex code is untouched. |

Where the switch lives:

- Dashboard: user menu, a "Language / Bahasa" radio group under the Light/Dark/System theme group. Language names are shown in their own language ("English", "Bahasa Indonesia").
- Public landing (signed-out visitors have no user menu): a compact "ID" / "EN" button next to the theme toggle at `md` and up, and a full-name entry inside the mobile menu below `md`.

`<html lang>` is set on the server from the resolved locale and kept in sync on the client after a switch. Stage ids, platform ids and every stored value are unchanged; labels come from `t.stages`, `t.formats`, `t.ideaStatus` and friends.

## Size

- 1,204 strings per language (same key set in both, checked by type and by test).

## Scope covered

Admin dashboard shell (sidebar, top bar, skip link, user menu), Pulse, Pipeline (including drag-and-drop screen-reader announcements), Calendar, Studio (with Publish panel and media picker), Ideation, Gallery and the image picker dialog, Inbox, Accounts, Analytics, Brand Profile, Copilot, Settings (site, team, AI), every Admin Panel block (overview, AI config, analytics, audit log, integrations, users, webhooks, settings), onboarding wizard, setup page, setup banner, auth screen, OAuth callback, error pages (`global-error`, both `error` boundaries, `not-found`), toasts, aria-labels, titles, placeholders, empty states, page metadata (`generateMetadata` in the root, dashboard, public, setup and OAuth layouts/pages), the public landing page, nav and footer, and the demo ribbon. Hidden labels inside shadcn primitives (dialog and sheet "Close", sidebar "Toggle sidebar" and sheet title) are translated too.

## Left in one language, and why

- **Seed and user data**: idea titles, post captions, inbox messages, media alt text, brand pillars, Copilot session titles, demo records in the Admin Panel (user names, webhook descriptions, page titles in "Top pages", API key labels, AI system prompt). Out of scope per the brief. A new draft or chat gets its default title ("Untitled draft" / "Draf tanpa judul") in the language active when it is created, because that title is stored data.
- **AI copilot output**: out of scope.
- **Product and brand names kept the same in both languages**: Cadence, Pulse, Studio, Pipeline, Copilot, Instagram, Threads, and the content formats Post, Reel, Carousel, Story, Thread (they are platform terms Indonesian creators use as-is). Also kept: "engagement", "hook", "caption", "Setup", "Webhook", "API key", "Bounce rate", "Retrieval (RAG)" and env var names. See open questions.
- **Raw third-party error text** (Meta/Threads API messages, `String(err)` details) passes through untranslated.
- **Developer-only code paths**: `components/image-picker/components/ImageBanner.tsx` and other files with no importer in the app (`backup-card`, `update-card`, `site-loader`, `workspace-switcher`, `dashboard-shell-advanced`, `secondary-sidebar`, `convex-image-upload`, `FilePicker`, `_placeholder`) were not translated. Unused shadcn primitives (`pagination`, `breadcrumb`, `spinner`) also keep their English labels.
- Server-side Convex messages keep their own wording in the backend; only the client display is translated. A new server message needs a row in `lib/i18n/server-messages.ts` to be translated, otherwise it shows as sent.

## Copy rules

- No em dash or en dash in any dictionary string (enforced by test). The landing page copy was rewritten without the em dashes it had (QA finding #6 covers these files) and without some AI-sounding phrasing; no new facts, numbers or claims were added.
- Indonesian uses "kamu", matching the existing app strings, and short labels for buttons ("Simpan draf", "Jadwalkan", "Terbitkan", "Keluar", "Hubungkan").

## Small refactors made along the way

- Stage labels: `STAGES` in `pipeline/shared.ts` lost its English `label`; `stageLabel()` is gone (use `t.stages`).
- `fmtDate()` / `rel()` in `_shared/utils` (which defaulted to `id-ID`, the source of "3 Des 2026" in English) were removed in favour of the locale-bound formatter.
- `errorMessage(e, t)` now takes the dictionary and maps the sanitized error category to a translated message.
- `buildAdminNav(state, t)` and `buildSettingsNav(t)` build labels from the dictionary; the unused `PUBLIC_NAV`, `PUBLIC_CTA`, `FOOTER_COLUMNS`, `FOOTER_TAGLINE` exports moved into `PublicChrome`.
- Admin Panel `FeatureBlock` gained a `key` and lost `label`/`description`; analytics KPI values are numbers with a unit instead of preformatted strings.
- `text-[11px]` → `text-xs` in the two image-picker hints and the landing inbox mock that I touched (12 px minimum).
- Landing analytics cards got `min-w-0` (they overflowed at 390 px in both languages before this change).
- `SiteNav` / `SiteShell` accept `menuExtras` / `navMenuExtras` for controls inside the mobile menu.

## Verification

| Check | Result |
|---|---|
| `npm run typecheck` | 0 errors |
| `npm run lint` | 0 errors, 21 warnings (baseline 21; no new ones) |
| `npm test` | 13 files, 106 tests passed (baseline 87 + 19 new in `tests/i18n.test.ts`) |
| `npm run build` | passes. Every route is now dynamic (ƒ) because the root layout reads the locale cookie; `/` was already client-data-driven. |

New tests (`tests/i18n.test.ts`): `id` has exactly the keys of `en`; every leaf is a string; no em or en dash in either dictionary; placeholders match between languages; locale resolution (cookie wins, invalid cookie ignored, Accept-Language with q-values, first supported language, English fallback, q=0 and `*` ignored); `fmt`, plural, `Intl` dates ("Dec 3, 2026" / "3 Des 2026") and numbers; server message mapping in both directions.

Browser check, against a fresh anonymous local Convex deployment inside this worktree (`CONVEX_AGENT_MODE=anonymous npx convex dev`), with throwaway auth keys generated for that deployment only. The main checkout's `.env.local`, `.convex/` and deployment were not used. Owner signed up as `owner@example.test`, sample content loaded through the onboarding wizard.

- Port note: the local Convex backend took port 3210 itself, so the Next dev server ran on **3220**.
- `curl` with `Accept-Language: id-ID` → `<html lang="id">` and the Indonesian hero; `en-US` → English; cookie `en` with `Accept-Language: id` → English.
- Switching in the user menu changed the page to Indonesian without a reload, set `<html lang="id">`, wrote `cadence-locale=id` with a 365-day expiry, and survived a reload.
- Leftover grep on rendered text, aria-labels, placeholders and titles: in English mode, 0 Indonesian lines across 25 screens (all dashboard views, all Admin Panel blocks, settings, landing, setup, 404). In Indonesian mode, the only English lines are seed data (idea titles, inbox messages, alt text, pillars, a webhook description) and the product terms listed above.
- No horizontal overflow at 390 px on landing, Pulse, Pipeline, Studio, Settings or 404 in either language (after the two fixes above). Buttons such as "Simpan draf", "Pindah ke Produksi", "Terbitkan", "Buka konsol" fit at 390 and 1440.
- No console errors or hydration warnings on landing, Pulse, Pipeline, Calendar and Setup in either language.

Screenshots (light mode) are in `docs/design/i18n-shots/`: Pulse, Pipeline, Studio, Settings, the user menu, the landing page and the 404 page, each at 1440 and 390 in `en` and `id`, plus the landing mobile menu, onboarding (both languages) and the auth screen.

## Open questions for the owner

1. Feature names: keep "Pulse", "Studio", "Pipeline" and "Copilot" in English in the Indonesian UI (current choice), or translate them (for example "Dasbor" for Pulse)?
2. Idea statuses in Indonesian: "Ide mentah / Dijajaki / Disetujui / Diarsipkan". Is "Ide mentah" right for *Spark*?
3. Stage words: *Ideation* → "Ide", *Published* → "Terbit", *Publishing* → "Menerbitkan". OK, or prefer "Diterbitkan" for *Published*?
4. "engagement", "hook", "caption", "insight", "Bounce rate" are kept as loanwords. Keep, or translate ("keterlibatan", "pembuka", "keterangan")?
5. Register: the Indonesian UI says "kamu". Switch to "Anda" for a more formal tone?
6. Viewer role → "Pembaca" and audit severity *Alert* → "Gawat". Acceptable?
