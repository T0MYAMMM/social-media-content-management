# QA: Seed to Bloom code port (`feat/seed-to-bloom-theme`)

- Date: 2026-12-02. Reviewer: independent QA, read-only on source. Diff: `docs/design-revamp..feat/seed-to-bloom-theme` (15 commits, 75 files).
- Spec: DESIGN.md, `directions/tokens-b.json`, `b.html`, `figma-build-log.md` (incl. Fix round 1), antislop and antislop-ui (mode "during").
- How the app was seen: a throwaway detached worktree in the scratchpad, `npm install --legacy-peer-deps`, a NEW anonymous local Convex deployment (`CONVEX_AGENT_MODE=anonymous npx convex dev`, port 3210, state kept in the scratchpad; no login, no cloud project). I generated throwaway JWT keys there with the same jose code as `scripts/setup-auth.mjs`, and set `SITE_URL=http://localhost:3200`. There is no `ADMIN_SIGNUP_KEY` on it. The first signup claimed owner with a generated `qa-…@example.test` account. Then "Skip setup", then `npx convex run seed:run`. To test the filled stages, I appended 2 example items (`[QA EXAMPLE] Failed post` and `[QA EXAMPLE] Post in flight`) to that throwaway deployment with `npx convex import --append`. I did not read, print or use the existing `ADMIN_SIGNUP_KEY`, the main checkout's `.env.local`, `.convex/` or `convex/_generated`, or any other secret.
- Browser: Playwright 1.65.1, Chromium 1255. Every number below comes from computed styles in the rendered app. The script parses each CSS colour on a canvas, blends alpha and opacity over the effective background, and computes WCAG 2.2 ratios.

## Findings

Priority: **HIGH** blocks the merge (a broken screen, an accessibility failure, a Hard Gate rule or a spec violation). "Pre-existing" means the same defect is on the base branch. It is listed when it sits in a file this branch touched, or when it fails the gate this branch claims.

| # | Pri | Where | Evidence | One-line fix |
|---|---|---|---|---|
| 1 | HIGH | `components/templates/personal-brand/slices/admin/pipeline/PipelineView.tsx:155`, `:193`; `app/globals.css` `:focus-visible` | Dark mode: the focus outline (`--focus` #c8aefa, 2 px, 2 px offset) is drawn on the card fill. It measures **1.15:1** on the Failed fill (#efbcb9) and **1.20:1** on the Publishing fill (#a9d2e5). The 3:1 focus-indicator minimum fails, and the ring is barely visible. Shot: `qa-port-shots/pipeline-focus-failed-1440-dark.png`. Light passes (5.60 / 5.54). | On stage-filled cards, draw the ring in the stage ink (`focus-visible:outline-current`), or use the B two-layer ring (bg inner + focus outer). |
| 2 | HIGH | `components/ui/button.tsx:27` (`sm` = 32 px), `PipelineView.tsx:155,193,446`, `studio/StudioView.tsx:340`, `components/ui/input.tsx` (36 px), plus Gallery, Accounts, Inbox, Calendar and Brand | R-03 / DESIGN.md target 44 px. At 390 px, the primary controls are under 44: Pipeline card actions and drag handle 32×32, platform filter 36. Studio "New" 32, "Add slide" 32, "Attach media" 32, Sketch/Story 24. Gallery "Add media" 32. Accounts Connect/Sync 28 and Remove 28×28. Inbox filters 30 and row actions 28. Calendar prev/next/Today 32. Brand pillar remove 32. Analytics tabs 29. Every text input 36. Only the default Button size became 44. | Give `sm`, `icon` and `icon-sm` a 44 px hit area on coarse pointers (`pointer-coarse:min-h-11`, or a padded `::after`), and make inputs `h-11` below `sm`. |
| 3 | HIGH | `calendar/CalendarView.tsx:193`; `inbox/InboxView.tsx:320`; `components/ui/tabs.tsx:67` | Text contrast below 4.5:1 in the rendered app. Out-of-month day numbers (`opacity-60` on ink-muted): **2.73** Light / **3.88** Dark. Inbox filter counts (`text-muted-foreground/70`): **3.42** Light. Inactive tabs (`text-foreground/60` on surface-2): **4.02** Light (Analytics account tabs, Admin Panel AI Config, Webhooks and Settings tabs). This contradicts the port log line "Muted text no longer uses opacity in the touched files". Shots: `calendar-1440-light.png`, `inbox-1440-light.png`, `analytics-1440-light.png`. | Use `text-muted-foreground` at full strength (6.25 or more), and drop the opacity on the day numbers and counts. |
| 4 | HIGH (pre-existing) | `components/templates/_shared/admin-panel/ui/tones.ts:42-74`; `blocks/analytics/AnalyticsBlockView.tsx:122`; `blocks/webhooks/endpoint-row.tsx:38`; `blocks/audit-log/diff-tree.tsx:43` | Admin Panel badges use dark-only palette tones (`text-emerald-300`, `text-amber-300`, `text-rose-300`, `text-zinc-300`, `text-emerald-400`, `text-rose-400`). In Light they measure **1.23 to 1.94:1** (Users "OWNER/ADMIN/EDITOR/VIEWER", Audit log counts and "UPDATED", Webhooks "ACTIVE/FAILING", Analytics deltas "+18.4%", AI Config "BALANCED"). Dark passes. The branch edited this file (`text-[10px]` → `text-xs`) and left the colours. Shots: `admin-panel-analytics-1440-light.png`, `admin-panel-audit-log-1440-light.png`, `admin-panel-webhooks-1440-light.png`. | Map TONES to the success, warning and danger tint/ink tokens, and neutral to muted. |
| 5 | HIGH | `studio/StudioView.tsx:344` | The disabled Studio mode "Sketch" uses `opacity-40`: label and icon **1.87** Light / **2.47** Dark. Fix round 1, finding 5, removed opacity disabled states, with disabled ink on disabled fill at 6.25 or more. | Use `disabled:bg-disabled-fill disabled:text-disabled-ink` instead of `opacity-40`. |
| 6 | HIGH (Hard Gate R-02) | `studio/StudioView.tsx:117`, `brand/BrandView.tsx:236,294,313,323`, `inbox/InboxView.tsx:296,358`, `accounts/AccountsView.tsx:388,419`, `onboarding/onboarding-wizard.tsx:120,121,127,196`, `admin-panel/blocks/integrations/IntegrationsView.tsx:93-308`, `settings/SettingsView.tsx:96`, the admin-panel "Demo data" notes, `app/layout.tsx:21-22` (page `<title>`) | About 40 em dashes in UI text of files this branch touched. They are visible on Studio, Brand Profile, Inbox and Accounts. The port log's gate reports R-02 as a landing-only failure. The copy is pre-existing, but the gate result is misreported. | Replace them with a comma, colon or period, and re-run the gate. |
| 7 | HIGH (pre-existing, not caused by this branch) | `app/(public)/layout.tsx:32` → `components/templates/personal-brand/shared/store.tsx:96` → `convex/accounts.ts:12` | **Confirmed.** A signed-out visit to `/` with Convex running renders "Aplikasi error". Console: `[CONVEX Q(accounts:list)] … Uncaught ConvexError: Harus login sebagai admin.` I reproduced it on this branch and on `release/cadence-v1.0.0`, with both frontends running against the same fresh deployment (0 users at first). `convex/` and these 3 files are identical across the two branches (`git diff --stat` empty). Shot: `base-landing-signedout-1440-light.png`. | Skip the admin queries in `StoreProvider` when the visitor is not signed in (`useConvexAuth`, `"skip"`), or move `StoreProvider` out of the public layout. |
| 8 | MEDIUM | `app/globals.css` (`h1` base rule) vs page headers, e.g. `pipeline/PipelineView.tsx:421` | Display type does not follow tokens-b `display` (44/50, weight 700; 34/40 mobile). Rendered h1: Pulse and Studio **24/32 w600**, Pipeline **30/36 w600** (also at 390). The utility `font-semibold` overrides the base weight of 700. Sizes differ from screen to screen. | Add one `PageHeader` with `text-[34px]/[40px] md:text-[44px]/[50px] font-bold` and use it on every screen. |
| 9 | MEDIUM | `pipeline/PipelineView.tsx:140-199` | Pipeline card titles are cut much shorter than on the base: "Threads vs IG t…" and "Habit stacking …" (about 14 characters at 1440, against about 20 on the base). The actions button and the drag handle stack in their own right-hand column, and the 1440 card leaves empty space under them. Shots: `pipeline-1440-light.png` vs `base-pipeline-1440-light.png`. | Put the handle in the stage row or beside the actions button, and allow `line-clamp-2` on titles. |
| 10 | MEDIUM | `pipeline/PipelineView.tsx:340` (`useSensor(KeyboardSensor)`) | The keyboard move works: Space lifts the card, 5 × ArrowRight reached Production, Space dropped it, and the toast confirmed the move. But each arrow moves the card 25 px instead of one column, and the live region reads raw ids: "Draggable item k577xxnz… was moved over droppable area production". | Pass dnd-kit `accessibility.announcements` that use the title and stage label, and a `coordinateGetter` that jumps one column per arrow. |
| 11 | MEDIUM | `calendar/CalendarView.tsx` (no `onKeyDown`) | Fix round 1, finding 1 specifies keyboard navigation for calendar cells. ArrowRight on the focused "3 Scheduled" cell left focus where it was, so only Tab works (42 cell stops). | Use a roving tabindex with arrow keys across the grid. |
| 12 | MEDIUM | `accounts/AccountsView.tsx:93,101`; `inbox/InboxView.tsx:83-85`; `components/setup/setup-health.tsx:169`; `admin-panel/blocks/analytics/funnel-and-pages.tsx:21,27` (violet gradient) | Raw Tailwind palette for status colours in touched files (connection state, sentiment, setup health, funnel). No raw hex outside `globals.css`. Contrast passes on Accounts and Inbox, but these colours sit outside the token system. The port log lists this as follow-up 5. | Map them to the success, warning, danger and chart tokens. |
| 13 | MEDIUM | `analytics/AnalyticsView.tsx:301,307` (plus the admin analytics charts) | Chart tick labels render at **11 px** (50 tspans on Analytics, 20 on Admin Analytics). The port claims a 12 px minimum for the admin console. | `tick={{ fontSize: 12 }}`. |
| 14 | MEDIUM (pre-existing) | `ideas/IdeaFormDialog.tsx:138,151`; the admin sign-up and sign-in form | "Platform" and "Status" `<Label>`s have no `htmlFor`, so the Select triggers have no accessible name from their label. The sign-up form fields (Name, Email, Password) are placeholder-only, with no visible label (R-39). | Add `htmlFor` with an `id` on `SelectTrigger`; give the auth fields visible labels. |
| 15 | LOW | `components/ui/select.tsx` (not touched) | The Select chevron (`opacity-50` muted) measures 2.24 to 2.67:1, under 3:1 for a control affordance. | Show the chevron at full ink-muted strength. |
| 16 | LOW | `pipeline/PipelineView.tsx:136` | Failed and Publishing cards have no edge: fill against column measures 1.06 / 1.07 in Light. Fix round 1 accepts this ("known limits"); the text and glyph still identify them. | Optional 1 px stage-mark edge. |
| 17 | LOW (pre-existing) | app shell | No skip link: 21 sidebar stops come before the main content on every screen. | Add a "Skip to content" link as the first focus stop. |
| 18 | LOW | `components/ui/button.tsx:9` | `disabled:pointer-events-none` stops the base `cursor: not-allowed` rule (R-39) from ever showing on disabled Buttons. | Drop `pointer-events-none`; `disabled` already blocks clicks. |
| 19 | LOW (pre-existing) | user menu, dates, errors | Mixed language: "Terang/Gelap/Sistem", "Lihat situs publik", "Keluar", "3 Des 2026", "Aplikasi error". | Use the English strings and the `en` locale for dates. |
| 20 | LOW (pre-existing) | `gallery/GalleryView.tsx:169` | The tile source and tags overlay appears on `group-hover` only, so keyboard users never see it. | Add `group-focus-within:opacity-100`. |
| 21 | LOW | `accounts/AccountsView.tsx` add dialog | An empty "Add account" submit only shows a toast ("Enter a handle"); there is no inline field error or `aria-invalid`. | Add an inline error on the field. |

## The five rules (rendered app)

| Rule | Result | Evidence |
|---|---|---|
| Quiet Pipeline board: only Failed and Publishing filled | PASS | 16 cards measured: 14 have surface fill (#fff / #14241f); Failed #ffe6e4 / #efbcb9; Publishing #cef0fe / #a9d2e5. |
| Glyph and word on every card | PASS | Every card's stage row has an svg and the word (e.g. "Scheduled 5 Des 2026", "Failed Was due…", "Publishing Sending now"). |
| Card edge ≥ 3:1 | PASS for quiet cards | `line-strong` against the column: 3.79 Light, 4.36 Dark (1 px). The filled cards have no edge (finding 16). |
| Pulse keeps filled cards | PASS | The 3 "Up next" cards use the scheduled fill with stage ink and an outlined chip (`pulse-1440-*.png`). |
| Pillars are a dot plus a label | PASS | Brand Profile shows a 12 px dot plus the name, with no fill (`brand-pillars-1440-light.png`). There are no other pillar renderings in the app. |
| Publishing animation stops and respects reduced motion | PASS | `stage-breathe`, 900 ms × 2, alternate, running at load; after 2.8 s, 0 animations. With `reducedMotion: 'reduce'`: 0 animations on all 12 screens. |
| Scheduled and publishing differ | PASS | Shape (closed bud vs open bud with sepals), fill (quiet vs filled), word, and motion all differ. |

## Other checks

- **Tokens.** I compared every hex in tokens-b.json (light and dark) with `app/globals.css`: **0 mismatches**. The Fix round 1 additions are present: dark `control-line` #5d7169, `disabled-fill/ink/line` and the 2 px focus ring. The pillar tint and ink values are not ported, which is correct for dot-only pillars. Radius names were remapped (lg 22, xl 28; tokens call them md and lg); this is documented in the port log.
- **Contrast, rendered, both modes, 12 screens.** Lowest normal text: 5.74 Light / 7.19 Dark, apart from findings 3, 4 and 5. Stage chip and fill text: 6.61 to 8.88. Quiet card stage word: 6.98 / 8.17. Focus ring: 6.41 / 9.36 against bg, but see finding 1 for the filled cards. Disabled Button "Save draft" and "Schedule" pass. Gallery tiles flagged at 1.00 were false positives: a hover-only overlay at opacity 0.
- **`@custom-variant dark`.** It now follows the `.dark` class (next-themes `attribute="class"`). The `dark:` uses I checked (AccountsView, InboxView, tabs `dark:bg-input/30`, inputs) now follow the toggle instead of the OS, which fixes them. I found no Dark text failures from this change.
- **Sidebar.** The active item is surface-2 with accent-ink (5.95 / 8.82). At 390 the sidebar sheet opens from "Toggle Sidebar" and closes with Escape.
- **Charts.** Grape series in both modes; the dark charts read clearly. The tick size is finding 13.
- **Commits.** All 15 are Conventional Commits, imperative and lower-case. A grep for Co-Authored-By, "Generated with", Claude, Anthropic or agent across the messages finds 0 hits. `convex/_generated` and `AGENTS.md` are not in the diff. In the main checkout they show as uncommitted local changes, which I left alone.
- **Local checks (main checkout):** `npm run typecheck`: 0 errors. `npm run lint`: 0 errors and 21 warnings (baseline). `npm test`: 86 passed (11 files).

## Click-through (recorded)

- Theme: user menu → "Gelap" sets `html.dark`; "Terang" removes it.
- Pipeline: keyboard lift, move and drop to Production works. Mouse drag Production → Ideation works, with a toast. Mouse drag to Scheduled is refused on purpose, with the toast "Pick a publish time first" (the item has no date). The actions menu opens with Production / Scheduled / Published / Delete and closes with Escape.
- Ideation: "New idea" opens a dialog, "Create idea" stays disabled until the title is filled, and Escape closes it.
- Calendar: the "3 Scheduled" cell opens a sheet, and Escape closes it.
- Gallery: "Add media" opens a dialog, and Escape closes it.
- Accounts: "Add account" opens a dialog; an empty submit shows the toast "Enter a handle"; Escape closes it.
- 390: "Toggle Sidebar" opens a sheet, and Escape closes it.
- Tab order: 44 to 45 stops per screen in both modes. Every stop has a visible outline or ring, except Next's dev-tools portal. The order follows the visual order: sidebar, top bar, then main.
- Console: **0** page errors and 0 console errors on all 36 screen captures and all interactions.
- 390 px: `scrollWidth` = 390 on all 12 screens (no horizontal scroll).

## Delivery Gate (antislop), on the running app

**Block 1 (Hard Gate): FAIL.** R-02: em dashes in admin copy (finding 6). R-03: touch targets under 44 px at 390 (finding 2); there is no overflow. R-25: text contrast (findings 3, 4, 5). R-32: the dark focus ring is invisible on filled cards (finding 1), and there is no arrow navigation in the calendar (finding 11). R-39: unlabelled Select fields and placeholder-only auth fields (finding 14), and disabled Buttons never show the not-allowed cursor (finding 18). These pass: R-17 and R-38 (seed data; my 2 example items are labelled `[QA EXAMPLE]` and exist only in the throwaway deployment), R-18, R-23, R-24 (every sidebar link opened a real page with an h1), R-26 (every control I clicked worked), R-27 (Pipeline has empty, loading and error states in code; the failed card shows its error), R-28, R-33, R-34 (both modes render on all 12 screens), R-35 (this run), R-36 and R-37.
**Block 2 (Purpose-Gate): PASS with notes.** R-04: Lucide is still used for generic icons, including Sparkles for AI (port follow-up 11). R-09: the "Manual/AI/Instagram" capsules on idea cards are pre-existing. R-01: the violet gradient bar in Admin Analytics (finding 12).
**Block 3 (Liveliness): YES.** Focal points: Pulse "Up next" filled cards; Pipeline Failed card. One grape accent. The seed-to-bloom glyph motif repeats. Dials 2/2/2 hold.
**Block 4 (Craftsmanship): FAIL on C-4.** The theme breaks keyboard focus in dark mode (finding 1) and admin tones break in light mode (finding 4). The other locks pass.

**Gate result: FAIL.** Findings 1 to 6 block the merge. Finding 7 is a pre-existing release blocker that this branch did not introduce.

## What I could and couldn't verify

| Area | Verified | How / why not |
|---|---|---|
| Signed-in admin screens, 12 × (1440 Light, 1440 Dark, 390 Light) | Yes | Fresh anonymous local deployment with a throwaway owner and seeded data. |
| Failed and Publishing card states | Yes | 2 example items imported into the throwaway deployment. |
| Ambiguous-failure notice and "View post" link | No | Needs `failureAmbiguous` plus a permalink; not seeded. |
| Real publishing (bud animation tied to a real publish) | Partly | Animation checked on an imported publishing item; there are no Meta keys, so there was no real publish. |
| Copilot chat replies, AI idea generation | No | No `ANTHROPIC_API_KEY` on the throwaway deployment (by design). |
| Landing page visuals at 390 | No | `/` crashes with Convex up (finding 7). The previous agent's Convex-down shots stand. |
| Admin Panel subpages | Light and Dark at 1440 | Audited by script; screenshots of 3 subpages. Not at 390. |
| Contrast | Rendered, both modes | Computed styles with alpha and opacity blended; WCAG 2.2 formula. |
| Screen-reader output | Partly | Only the dnd-kit live-region text; no real screen reader. |
| Performance (R-40) | Not measured | No Lighthouse or Web Vitals run. |

## Screenshots (`docs/design/qa-port-shots/`)

- 36 screen captures: `{pulse,ideation,studio,pipeline,calendar,gallery,analytics,inbox,accounts,brand,copilot,admin-panel}-{1440-light,1440-dark,390-light}.png`. Studio opens with a story-format draft selected. These were taken before the 2 QA example items were added, apart from the Studio 390 detail.
- States: `pipeline-states-1440-{light,dark}.png`, `pipeline-states-1440-light-reduced.png`, `pipeline-keyboard-drag-1440-light.png`, `pipeline-mouse-drag-1440-light.png`, `pipeline-focus-failed-1440-{light,dark}.png`, `studio-390-light-detail.png`.
- Dialogs and sheets: `ideation-dialog-1440-light.png`, `calendar-sheet-1440-light.png`, `gallery-dialog-1440-light.png`, `accounts-dialog-1440-light.png`, `sidebar-sheet-390-light.png`, `brand-pillars-1440-light.png`.
- Admin Panel: `admin-panel-{analytics,audit-log,webhooks}-1440-{light,dark}.png`.
- Base branch (`release/cadence-v1.0.0`, same deployment): `base-landing-signedout-1440-light.png`, `base-{pipeline,studio,inbox}-1440-light.png`.

Cleanup: both scratch worktrees were removed with `git worktree remove --force`, and `git worktree list` shows only the main checkout. The throwaway deployment data is in the scratchpad only (`…/29d8732d-…/scratchpad/qa-convex-local-data`). Ports 3200, 3201, 3210 and 3211 are free.
