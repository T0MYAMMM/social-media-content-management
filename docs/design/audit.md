# Cadence UX audit (input for the design revamp)

Date: 2026-12-01. Scope: read-only audit of `/` and `/dashboard/admin`. Direction brief: `DESIGN.md`. Antislop mode: during (set by owner for this project), applied here in "after" format.

## 0. What could and could not be captured

| Item | Result |
|---|---|
| Dev server | `npm run dev` started on :3200, pages served 200. Stopped at the end of the audit. |
| Convex backend | `.env.local` points at an anonymous local deployment (`NEXT_PUBLIC_CONVEX_URL` on 127.0.0.1:3212). Nothing listens there, the browser console shows `ERR_CONNECTION_REFUSED` on the sync WebSocket. |
| Admin console | `/dashboard/admin` is behind `AdminGate` (`components/admin-gate.tsx:25-45`): Convex auth, then onboarding, then dashboard. Without a backend it shows the sign-in card. Starting `npx convex dev` would write `convex/_generated` and create an owner account, both out of scope (read-only on app code). **Blocked: Pulse, Ideation, Studio, Pipeline, Calendar, Analytics were not captured.** Section 2 to 4 for those screens come from code. |
| Tool used | Python Playwright with the installed Chromium 1255 (scripts kept in the scratchpad, not in the repo). |

Screenshots (8 PNG) in `docs/design/audit/screens/`:

| File | Content |
|---|---|
| `landing-1440-light.png`, `landing-1440-dark.png` | `/` full page, 1440 px |
| `landing-390-light.png`, `landing-390-dark.png` | `/` full page, 390 px |
| `admin-gate-1440-light.png`, `admin-gate-1440-dark.png` | `/dashboard/admin` sign-in card, 1440 px |
| `admin-gate-390-light.png`, `admin-gate-390-dark.png` | same, 390 px |

The round dark "N" at the bottom left of the gate shots is the Next.js dev indicator, not app UI. Colour contrast numbers below are computed from the OKLCH tokens (approximate, not measured in a browser).

## 1. Token and component inventory

### 1.1 Tokens (`app/globals.css`, `app/layout.tsx`)

| Group | Current value | Where |
|---|---|---|
| Direction | "Editorial warm paper": warm neutrals, one terracotta accent, serif display | `globals.css:8-10` |
| Surfaces (light) | `background` oklch(.992 .004 83), `card` oklch(1 .002 83), `secondary` .955, `muted` .958, `accent` .95 | `globals.css:12-25` |
| Ink (light) | `foreground` oklch(.205 .014 58), `muted-foreground` oklch(.515 .02 58) | `globals.css:13,23` |
| Primary | near-black oklch(.245 .018 55). The primary button is dark ink, not the brand colour | `globals.css:18` |
| Brand accent | `--brand` oklch(.585 .13 42) terracotta, also `--ring`; dark: oklch(.72 .12 48) | `globals.css:26,32,53,59` |
| Danger | `--destructive` oklch(.577 .245 27.3) | `globals.css:28` |
| Border / input | oklch(.9 .011 74); dark: white at 10% / 15% | `globals.css:30-31,57-58` |
| Radius | `--radius: 0.5rem`; sm 4, md 6, lg 8, xl 12 px. Badges are `rounded-full` (`components/ui/badge.tsx:8`), buttons `rounded-md` | `globals.css:33,86-89` |
| Shadows | `--shadow-soft`, `--shadow-lift` (light and dark variants) | `globals.css:34-35,60-61` |
| Fonts | Hanken Grotesk (`--font-sans`) and Fraunces 400-700 with italic (`--font-display`); `h1, h2, h3` forced to Fraunces 600, tracking -0.018em | `layout.tsx:10-17`, `globals.css:109-116` |
| Background pattern | 22 px radial dot grid at 2.5% alpha on `body` | `globals.css:100-107` |
| Motion | `.reveal` fade-up 0.6 s (`:128-135`), card-in-link hover lift translateY(-4px) + shadow (`:148-157`), press scale .985 (`:160-164`), `.link-underline` (`:168-185`). All gated by `prefers-reduced-motion: no-preference` | `globals.css` |
| Sidebar active item | brand tint 14% + brand text + 2 px inset left bar | `globals.css:194-211` |
| Theme | `next-themes`, class strategy, default `system`, toggle in public nav and admin top bar | `layout.tsx:28` |
| Gaps | No `--sidebar-*`, `--chart-*` or status tokens are defined, although `components/ui/sidebar.tsx:142,173,190` uses `bg-sidebar` and `text-sidebar-foreground`. In Tailwind 4 an unmapped colour utility produces no CSS, so the sidebar background and the shadcn chart colours likely fall back to transparent or unset. Not verified in a browser (admin blocked). Status colours are raw Tailwind palette classes (see section 3) | `globals.css` (absence) |

Type sizes: `text-[9px]` to `text-[11px]` appears 158 times outside `components/ui/` (chips, hints, badges).

### 1.2 shadcn components: what the app imports

`components/ui/` holds about 50 files. Count of non-`ui/` files importing each (admin console only in brackets, from `app/dashboard`, `components/templates`, `components/setup`, `components/onboarding`, `components/admin`):

button 58 (41), badge 24 (23), card 19 (14), input 17 (12), textarea 8 (8), label 8 (8), select 7 (7), sidebar 6 (6), dropdown-menu 6 (6), skeleton 5 (4), scroll-area 5 (5), dialog 5 (4), tabs 4 (4), slider 4 (4), separator 4 (4), avatar 4 (4), alert-dialog 4 (4), switch 2 (2), sheet 2 (2), chart 2 (2), table 1 (1), progress 1 (1), collapsible 1 (1), theme-toggle 1, accordion 1 (marketing FAQ).

Never imported outside `ui/`: breadcrumb, input-group, navigation-menu, tooltip, hover-card, direction, aspect-ratio, menubar, checkbox, spinner, sonner (the app uses `sonner` directly in `layout.tsx:6,33`), field, empty, alert, pagination, kbd, popover, context-menu, radio-group, button-group, toggle, native-select, item, toggle-group. Do not build these in Figma first.

Icons: `lucide-react` in 72 files, one file uses `@tabler/icons-react`, none use Phosphor (listed in `package.json` but unused).

### 1.3 Cadence-specific UI pieces the design system must cover

Paths relative to `components/templates/personal-brand/slices/admin/` unless noted.

| Piece | File | Notes |
|---|---|---|
| Stage chip (`StatusChip`) | `pipeline/StatusChip.tsx` | Badge outline + icon + label. Icons: Lightbulb, Layers, CalendarClock, Loader2 (spins), CheckCircle2, AlertTriangle. Used on pipeline cards (`PipelineView.tsx:144` only for publishing and failed), calendar rows (`CalendarView.tsx:76,262,296`), studio drafts (`StudioView.tsx:229`) |
| Stage tint map | `pipeline/shared.ts:40-47` | The only stage colour source |
| Pipeline card (`CardInner`) | `pipeline/PipelineView.tsx:~111-200` | Thumb 44 px, title, platform badge, format badge, failed or ambiguous notices, when line, drag handle, move menu |
| Pipeline column | `pipeline/PipelineView.tsx` (`Column`, 4 columns from `shared.ts:5-10`) | Drag and drop with dnd-kit; `KeyboardSensor` imported at `:8`. Publishing and failed live in the Scheduled column (`shared.ts:21`) |
| Format thumb placeholder | `pipeline/PipelineView.tsx:81-92`, `shared.ts:31-37` | 3-letter uppercase tile, 5 tints |
| Platform badge | `pipeline/PipelineView.tsx:96-103`, `pipeline/shared.ts:23-26` | Instagram and AtSign (Threads) Lucide icons. `platformMeta` is re-declared in `accounts/AccountsView.tsx:68` and `inbox/InboxView.tsx:77` |
| Idea card + score chip | `ideas/IdeaCard.tsx` | Score chip 4 bands (`:26-32`), source badge, platform badge, hashtags, actions menu |
| Idea board columns | `ideas/IdeasView.tsx:16-21` | spark, exploring, approved, archived |
| Idea form dialog | `ideas/IdeaFormDialog.tsx` | |
| KPI tile (`StatCard`) | `components/templates/_shared/ui/stat-card.tsx` | Icon + label + value, optional href. Used 4x in Pulse (`pulse/PulseView.tsx:107-132`) |
| Pulse panels (`Panel`, `Empty`) | `pulse/PulseView.tsx` (`:331` Empty, `:339` skeleton) | Up next, inbox, top movers, accounts |
| Calendar month cell | `calendar/CalendarView.tsx:164-215` | 7-col grid, today = filled brand circle (`:197`), items as stage-tinted 10 px chips (`:209-210`) |
| Calendar timeline row / day detail | `calendar/CalendarView.tsx:232-300` | |
| Chart card + tooltip + axes | `analytics/AnalyticsView.tsx:187-247` | recharts, `var(--brand)` and `var(--muted-foreground)` only. Area, line, bar |
| Chart mock (marketing) | `components/marketing/Analytics.tsx` | Hand-built bars + sparkline |
| Sidebar nav | `components/templates/_shared/ui/admin-sidebar.tsx`, nav model `components/templates/personal-brand/shared/nav-config.ts:80-140` | 5 groups: Overview, Create, Audience, Brand & AI, Admin Panel. 11 primary items with count badges |
| Top bar | `components/templates/_shared/ui/admin-topbar.tsx` | Notification dot `bg-amber-500` (`:57`) |
| Workspace switcher / nav user | `_shared/ui/workspace-switcher.tsx`, `nav-user.tsx` | |
| Copilot chat bubbles | `copilot/CopilotView.tsx:361-385` | User: brand fill, `rounded-2xl`. Assistant: card with border, "Grounded in N items" line. Typing state `:295`, empty state `:335`, session list `:237-270` |
| Copilot bubble (marketing) | `components/marketing/Copilot.tsx:69-75` | |
| Inbox row + sentiment dot | `inbox/InboxView.tsx:83-85`, `:99` | Quick replies include emoji (`:413`) |
| Accounts card + connection badges | `accounts/AccountsView.tsx:93-101` | |
| Brand profile form + pillars tag input | `brand/BrandView.tsx:331-338` | Pillars are free text strings, no colour, no icon |
| Media gallery grid + picker | `gallery/GalleryView.tsx`, `studio/MediaPickerDialog.tsx`, `components/image-picker/` | |
| Studio: editor, slides, publish panel, ambiguous-failure notice | `studio/StudioView.tsx`, `SlidesEditor.tsx`, `PublishPanel.tsx`, `AmbiguousFailureNotice.tsx` | Amber notice box (`AmbiguousFailureNotice.tsx:28`) |
| Ambiguous confirm dialog | `pipeline/AmbiguousConfirmDialog.tsx` | |
| Settings / admin panel blocks | `settings/SettingsView.tsx`, `components/templates/_shared/admin-panel/blocks/*` | Contains `violet-500` gradient bar and rose and emerald text (`funnel-and-pages.tsx:21,27`, `AnalyticsBlockView.tsx:122`) |
| Auth gate, onboarding wizard | `components/admin-gate.tsx`, `components/onboarding/onboarding-wizard.tsx` | Sign-in card seen in screenshots |
| Setup banner, update card, backup card | `components/setup-banner.tsx`, `components/admin/*` | |
| Skeletons, loader | `components/skeletons.tsx`, `components/site-loader.tsx`, `app/dashboard/loading.tsx` | |
| Error pages | `app/dashboard/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx` | |
| Toasts | `sonner` in `app/layout.tsx:33`, bottom right | |
| Marketing blocks | `components/marketing/*` (Hero, Problem, Pipeline, Copilot, Media, Analytics, Integrations, Pricing, Faq, FinalCta, AppMock, Section/Eyebrow) | |
| Demo ribbon | `components/demo-ribbon.tsx` | Demo deployment only |

## 2. Status and colour semantics in use today

### 2.1 Pipeline stages

Source of truth: `pipeline/shared.ts:40-47` (`stageTint`), `pipeline/StatusChip.tsx:8-15` (icons), `convex/schema.ts:18-26` (enum).

| Stage | Tint classes | Icon | Real signal |
|---|---|---|---|
| ideation | `bg-muted text-muted-foreground` | Lightbulb | grey |
| production | `bg-accent text-accent-foreground` | Layers | grey, almost identical to ideation |
| scheduled | `bg-brand/15 text-brand border-brand/30` | CalendarClock | terracotta |
| publishing | same as scheduled + `animate-pulse` | Loader2 spinning | terracotta, only the pulse differs |
| published | `bg-primary/15 text-primary` | CheckCircle2 | near-black/grey, not green |
| failed | `bg-destructive/10 text-destructive` | AlertTriangle | red |

Visible columns: Ideation, Production, Scheduled, Published (`shared.ts:5-10`). Failed and publishing are routed into the Scheduled column by `columnOf` (`shared.ts:21`). Pipeline cards show the chip only for publishing and failed (`PipelineView.tsx:144`), so ideation, production, scheduled and published cards carry the stage only by column. A fifth state, "ambiguous failure" (may already be live), is a failed item with `failureAmbiguous`, shown as amber text with an AlertTriangle (`PipelineView.tsx:147-150`).

### 2.2 Idea statuses

Labels and hints at `ideas/IdeasView.tsx:16-21` (Spark: raw, unfiltered; Exploring: worth developing; Approved; Archived: parked for later). Status is shown by column only. There is no status colour. The only colour on an idea card is the score chip (`ideas/IdeaCard.tsx:26-32`): >=75 brand, >=50 `amber-500`, >=25 muted, else muted/60. The move menu uses `capitalize` on the raw status string (`:79,84`).

### 2.3 Platforms

Instagram: Lucide `Instagram`. Threads: Lucide `AtSign`. Neutral outline badge or secondary badge, no platform colour (`pipeline/shared.ts:23-26`, `PipelineView.tsx:96-103`, `IdeaCard.tsx:111-114`). The platform map is duplicated in three files (`pipeline/shared.ts`, `accounts/AccountsView.tsx:68`, `inbox/InboxView.tsx:77`).

### 2.4 Brand pillars

Stored as `string[]` on the brand profile (`convex/schema.ts:176`), edited as a tag input (`brand/BrandView.tsx:331-338`), counted for onboarding completeness (`:204`). **No UI shows pillars on content, ideas, calendar or analytics today, and no colour exists for them.** Pillar hues in `DESIGN.md` are new work, and the data model has no link from an idea or content item to a pillar (idea `tags: string[]` is the nearest field, `schema.ts:~60`).

### 2.5 Other colour uses (raw Tailwind palette, outside the token set)

| Meaning | Classes | Location |
|---|---|---|
| Format tint (post, reel, carousel, story, thread) | `brand/15`, `primary/15`, `secondary`, `accent`, `muted` | `pipeline/shared.ts:31-37` |
| Score mid band, warnings | `amber-500`, `amber-600`, `amber-700` | `IdeaCard.tsx:29`, `CalendarView.tsx:302`, `PipelineView.tsx:147`, `AmbiguousFailureNotice.tsx:28-29` |
| Account connected (green) / needs attention (amber) | `green-600`, `amber-600` | `accounts/AccountsView.tsx:93,101` |
| Sentiment positive / neutral / negative | `green-500`, `amber-500`, `red-500` (dot + text) | `inbox/InboxView.tsx:83-85` |
| Brand voice do / do not | `green-600`, `red-600` | `brand/BrandView.tsx:129` |
| Top bar notification dot | `amber-500` | `_shared/ui/admin-topbar.tsx:57` |
| Admin-panel analytics | `emerald-400`, `rose-300/400`, `violet-500` gradient | `_shared/admin-panel/blocks/...` |
| Charts | `var(--brand)` for the main series, `var(--muted-foreground)` second series | `analytics/AnalyticsView.tsx:192-244` |
| Calendar today | brand-filled circle | `calendar/CalendarView.tsx:197` |

## 3. Antislop audit, "after" format

Tier mapping: Hard Gate = HIGH, Purpose-Gate = MEDIUM, Quality Locks = LOW. Dials declared in `DESIGN.md`: app ENERGY 2 / RHYTHM 2 / MOTION 2, marketing may go to 3 / 3. Findings describe the current UI. Nothing was fixed.

### HIGH (Hard Gate)

1. **R-03 Mobile responsiveness. Landing page overflows horizontally at 390 px.** Measured `scrollWidth` 481 px against a 390 px viewport (light and dark). Offenders: a card with `right=481` and its bar chart row in the marketing analytics mock (`components/marketing/Analytics.tsx:~46-70`, flex row of 7 bars with `gap-3` inside a `p-6` card). Admin gate at 390 px does not overflow.
2. **R-03 Tap targets under 44 px.** On the 390 px landing: theme toggle 36 x 36, menu toggle 36 x 36, nav CTA 151 x 32, hero CTAs 40 high, footer social links 36 x 36. In the admin the shared Button default is `h-9` (36 px), `xs` is 24 px, `icon-xs` 24 px (`components/ui/button.tsx:30-37`). `DESIGN.md` asks for 44 x 44.
3. **R-02 Em dash in UI text.** U+2014 occurs on 229 lines of app and component source (some are code comments). Visible examples: page title and description (`app/layout.tsx:20-21`), hero H1 "Run your whole content rhythm [em dash] from spark to published." (`components/marketing/Hero.tsx:38`), hero body (`:46`), pipeline notice "May already be live [em dash] check ..." (`PipelineView.tsx:149`), "Retrying [em dash] ..." (`:~170`), footer tagline (`nav-config.ts:61`), brand page intro (`brand/BrandView.tsx:235`), copilot intro (`copilot/CopilotView.tsx:183`), inbox quick reply (`inbox/InboxView.tsx:413`). The hero screenshot shows the dash in the H1.
4. **R-25 Colour contrast below AA (computed).** Brand terracotta text on the page background: about 4.3:1 (needs 4.5 for small text). Brand text on its own 10% and 15% tint (used by `stageTint.scheduled`, score chip, Analytics "+24%" pill, sidebar active item): about 3.8 to 4.0:1. Brand-foreground on brand fill (primary-looking CTAs, user chat bubble `CopilotView.tsx:368`, today circle): about 4.3:1. Status text `text-amber-600` about 3.1:1 and `text-green-600` about 3.2:1 on the light background (`AccountsView.tsx:93,101`, `InboxView.tsx:83-84`, `IdeaCard.tsx:29`). Dark mode passes (about 7.3:1 for brand and muted text). Text at 9 to 11 px (158 uses) makes the light-mode misses worse.
5. **R-24 / R-26 Dead footer links.** "Privacy" and "Terms" point to `#` (`components/templates/personal-brand/shared/nav-config.ts:55-56`). The product offers sign-up and pricing, so those pages are needed (antislop-ui, "Demo Without a Product").
6. **R-17 / R-38 / R-36 Unlabelled sample numbers and plans on the marketing page.** "+24%" reach delta and bar heights (`components/marketing/Analytics.tsx:~55`, `BARS`), sample comment text (`:14`), pricing tiers $0 / $24 / $79 with feature lists (`components/marketing/Pricing.tsx:11-43`). None is marked `[REAL DATA]` or sample, and the README describes a self-hosted template with no billing. Needs an owner decision: real, labelled, or removed.
7. **R-27 UI states: present but thin.** Skeletons, an error boundary and empty strings exist (`app/dashboard/error.tsx`, `loading.tsx`, `PulseView.tsx:339`, `PipelineView.tsx` skeleton columns). Empty copy mostly names no cause and no next action: "Inbox is clear.", "No post metrics yet.", "No accounts connected yet." (`PulseView.tsx:187,215,246`), "No analytics snapshots for this account yet." (`AnalyticsView.tsx:184`). The pipeline loading state is four pulsing grey blocks (`PipelineView.tsx:~447`). Not verified live (admin blocked), judged from code.
8. **R-32 / R-39 Focus and affordances.** Copilot input uses `outline-none` with only a border colour change on focus (`CopilotView.tsx:312`), no ring. Buttons and badges use `focus-visible:ring-[3px]` (`button.tsx:8`, `badge.tsx:8`), which is fine. No base `cursor: pointer` for buttons, links or custom roles (none in `globals.css` or `button.tsx`; Tailwind 4 preflight leaves buttons on the default cursor). Row actions are hidden until hover (`opacity-0 group-hover:opacity-100`, `CopilotView.tsx:267`, idea menu fades at `IdeaCard.tsx:~59`), which hides them from touch users. Calendar day cells set `cursor-pointer` on a grid cell (`CalendarView.tsx:190`): check it is a real button. Keyboard drag exists in the pipeline (`KeyboardSensor`, `PipelineView.tsx:8`) but its activation was not tested.
9. **R-39 Reduced motion for utility animations.** `.reveal` and the hover lift are gated (`globals.css:133,146`), but `animate-spin` (StatusChip, copilot, gate spinner) and `animate-pulse` (`shared.ts:44`, skeletons) use the Tailwind utilities with no `motion-safe` or media query.
10. **R-34 Both themes: landing and gate work, admin unverified.** Light and dark screenshots of landing and gate show no broken styles. The admin shell uses `--sidebar-*` and chart tokens that are not defined (section 1.1), so its dark and light rendering needs a live check once data loads.
11. **R-35 Not verified by click-through.** The admin could not be run end to end (blocker above). Landing: no click-through was recorded. Treat all admin interaction claims as unverified.

### MEDIUM (Purpose-Gate)

12. **R-07 Background dot grid.** `body` carries a 22 px radial-dot pattern at 2.5% alpha (`globals.css:100-107`), written as "faint warm grain". `DESIGN.md` already removes it.
13. **R-01 / R-29 Stage colour carries little information.** Four of six stages are neutral (ideation `muted`, production `accent`, published `primary/15`). Scheduled and publishing share the same terracotta, which is also the brand accent, link colour, focus ring, sidebar active colour, chart colour and today marker (`shared.ts:40-47`, `globals.css:26,194-211`, `AnalyticsView.tsx:192-244`, `CalendarView.tsx:197`). Published is not green, and format tints reuse the same four tokens (`shared.ts:31-37`). The accent is excessive (antislop-ui "Excessive Accent Color") and status cannot be read from colour. Palette also adds raw amber, green, red, emerald, rose and violet in about 12 places (section 2.5), over the 2-3 core + 1 accent cap.
14. **R-04 Generic and library-default icons.** Lucide in 72 files. Sparkles (31 uses) is the Brand Profile nav icon (`nav-config.ts:~91`), the hero pill icon (`Hero.tsx:29`), copilot empty state and send button (`CopilotView.tsx:208,339`), AI source badge (`IdeaCard.tsx:~119`). Bot is the Copilot nav icon. No written relevance for these. Format and platform use Lucide `AtSign` for Threads and `Instagram`.
15. **R-09 Badges and pills without need.** Hero eyebrow pill above the H1 repeating the page topic, with Sparkles and shadow (`Hero.tsx:28-31`); "Most popular" capsule on the middle price tier (`Pricing.tsx:85-87`); "demo" capsule with uppercase (`demo-ribbon.tsx:19-22`). The shared `Badge` is `rounded-full` and used in 23 admin files for format, platform and source labels (`badge.tsx:8`), so most metadata looks like the same capsule. `StatusChip` is functional and not part of this finding.
16. **R-06 Small uppercase tracked labels.** 22 uses of uppercase + tracking. Every marketing section opens with `Eyebrow` at `tracking-[0.18em]` (`components/marketing/Section.tsx:26-33`), the sign-in card has "ADMIN" (screenshot), format thumbs use uppercase 10 px (`PipelineView.tsx:86`). Fraunces and Hanken Grotesk have a written reason ("Editorial pairing", `layout.tsx:9`), which `DESIGN.md` now replaces.
17. **R-12 Shadow and hover lift as default.** `--shadow-soft` on marketing cards, `shadow-sm` on pipeline cards (`PipelineView.tsx:~134`), 16 arbitrary large shadows, and every card wrapped in a link lifts 4 px with `--shadow-lift` (`globals.css:153-157`). Elevation is not reserved for popovers and dragging.
18. **R-19 Motion not tied to a stated purpose.** `.reveal` fade-up on page content (`PulseView.tsx:91` and marketing sections), press scale on every button (`globals.css:160-164`), endless `animate-pulse` on the publishing chip (`shared.ts:44`) while the icon also spins (`StatusChip.tsx:23`). Double motion on one state, endless, against MOTION dial 2.
19. **R-14 / R-05 Identical card sets on the landing page.** Problem (4 cards), Pipeline (4 cards), Media (5 cards), Integrations, Pricing (3 columns): each is centered title + subtitle + equal card grid (`components/marketing/MarketingPage.tsx:19-28`). Order is hero, problem, 4 stages, copilot, media, analytics, integrations, pricing, FAQ, final CTA, which is the template sequence. RHYTHM 3 is not met.
20. **R-20 Identity rests on font and one hue.** Swap "Cadence" for another name and the page still reads as a generic warm-editorial SaaS site: serif H1, terracotta accent, cream background, mock app window under the hero (`AppMock.tsx`). No identity motif is repeated anywhere. `DESIGN.md` asks for a rhythm or growth motif.
21. **Default dashboard shell (antislop-ui App and Dashboard).** Pulse is sidebar, top bar, four equal stat tiles, then panels (`PulseView.tsx:107-132`). The four tiles have equal weight (Drafts, Scheduled this week, Unread, Followers), so no single decision leads the screen. Values come from the store, so they are real, not invented.

### LOW (Quality Locks)

22. **R-16 / copy.** No stock buzzwords found in marketing or admin copy. "AI partner" and "AI copilot" appear as product names. Two languages are mixed in the UI: Indonesian strings in the gate ("Akun admin dibuat dari env", `admin-gate.tsx:~74`) and the demo ribbon ("Deploy situs ini", "Source di GitHub", `demo-ribbon.tsx`) beside English elsewhere.
23. **Emoji in copy.** Quick replies with emoji (`inbox/InboxView.tsx:413`) and a sample comment (`marketing/Analytics.tsx:14`). They are user-content samples, so lower priority.
24. **R-11 Radius.** Shared set is coherent (4 to 12 px) but `rounded-full` appears 42 times (badges, avatars, pills, FAB) and `rounded-2xl` on chat bubbles and inputs. Low risk, listed for the radius rules in the new system.
25. **R-08 Arrows.** One arrow on the hero CTA (`Hero.tsx:57`). Within the cap.
26. **R-15 CTA copy.** Mostly specific ("Open the console", "Compare plans"). "Start free" and "Talk to us" are close to defaults.
27. **R-37 / R-31 Direction mismatch.** The code still implements the "editorial warm paper" direction that `DESIGN.md` replaces. Reasons are written for the old direction in `globals.css:8-10` and `layout.tsx:9` and will be stale.

Checked, no finding: glassmorphism is within cap (6 `backdrop-blur` uses: sticky site nav `_shared/ui/site-nav.tsx:35`, demo ribbon, gallery overlays, brand save bar); no blue-purple gradient on the main surfaces (27 `gradient` uses, mostly brand tint fades; one violet gradient bar in the admin-panel analytics block); no fake testimonials, no logo bar, no stock people photos; the sidebar left inset bar marks the active item, which is a real state; marketing FAQ questions are product specific.

## 4. Inputs for the design system

Ranked by how often they appear in the app (usage counts from section 1.2 and the slices).

**Foundations**
- Light and dark colour sets with named roles: surface, surface-raised, ink, ink-muted, line, brand, brand-ink, danger, focus ring. All text pairs at AA (fix the 4.3:1 brand and 3.1:1 amber and green cases).
- 6 stage hues (fill + ink) and 6 to 8 pillar hues, each with a label, plus an icon or shape per stage. No status or pillar colour exists in code today, so these are new tokens.
- Radius scale with jobs (control, card, hero shape), elevation scale used only for popover, dialog and drag, spacing scale.
- Type: one display face and one UI face (or one variable family), sizes with a minimum of 12 px (replace the 9 to 11 px chips).
- Icon set decision (Lucide default today), including platform icons for Instagram and Threads.
- Motion tokens: short (<=200 ms), sheet (<=300 ms), reduced-motion variants, one "settle into stage" and one "published" moment.

**Components, most used first**
1. Button: default, secondary, outline, ghost, destructive, link; sizes at 44 px for touch plus compact desktop; icon-only; states default, hover, focus, active, disabled, loading.
2. Badge / chip family: stage chip (6 stages, publishing animated), platform badge, format badge, source badge, count badge, notification dot.
3. Card: content card, link card, stat tile.
4. Text input, textarea, label, select, slider, switch, with error and disabled states (admin forms use all of these).
5. Pipeline card (draft, scheduled with date, published with date, publishing, failed with error, ambiguous failure, dragging) and pipeline column (default, drag-over, empty, loading).
6. Idea card (score chip bands, source, platform, tags, actions menu) and idea column (4 statuses).
7. Dropdown menu, dialog, alert dialog, sheet (mobile nav), tabs, scroll area, separator, avatar (initials only).
8. Sidebar nav: group label, item with icon, count badge, active, hover, collapsed; plus mobile drawer and top bar with theme toggle.
9. KPI tile (4-up on Pulse, plus a hero-number variant for the display face).
10. Calendar month cell (default, today, out-of-month, with 1 to n items, overflow "+n"), timeline row, day detail.
11. Chart kit: area, line, bar, tooltip, axis, legend, with pastel-safe 3:1 series colours; empty chart state.
12. Copilot: user bubble, assistant bubble (with grounded-sources line), typing, session list item, composer, empty state.
13. Empty state, loading skeleton, error state: each with cause and next action, one pattern per surface (page, card, list).
14. Inbox row with sentiment marker (needs non-colour signal), account card with connection state, gallery tile, media picker.
15. Toast (success, error), banner / notice (info, warning, ambiguous failure), setup banner.
16. Auth card, onboarding wizard steps.
17. Marketing: nav, hero, section header, feature block, pricing card, FAQ accordion, footer, CTA band (only if the landing page is in scope for Figma).

**Sample screens named in `DESIGN.md`:** Pulse and Pipeline. Use the 4 stages visible in the pipeline plus publishing and failed in the Scheduled column, and the real data shape in `convex/schema.ts`. Numbers on the screens need `[REAL DATA]` marks or come from the seed (`npx convex run seed:run`), which could not be run here.

**Open owner questions that the audit surfaced**
- Pricing tiers and the reach delta on the landing page: real, sample (labelled) or removed (findings 6).
- Do pillars attach to ideas and content items? Today they are free text on the brand profile only (section 2.4).
- Should published read as green? Current published is neutral and `DESIGN.md` assigns mint or green.
