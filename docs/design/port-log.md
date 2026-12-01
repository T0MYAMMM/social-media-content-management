# Code port log: Seed to Bloom (direction B)

- Branch: `feat/seed-to-bloom-theme`. Date: 2026-12-02. Not pushed.
- Sources: `DESIGN.md`, `docs/design/directions/tokens-b.json`, `b.html`, `docs/design/figma-build-log.md` (incl. Fix round 1), `docs/design/audit.md` §1 and §2.
- Antislop: mode `during` (set by the owner). Delivery Gate at the end of this file.
- Figma: 0 calls. Every value was settled by tokens-b.json, b.html and the build log.

## What changed, per area

### Theme (`app/globals.css`, `app/layout.tsx`)
- B's semantic roles in `:root` and `.dark` (hex from tokens-b.json). shadcn names map onto them in one shared block, so existing components keep working: `--background` = bg, `--card`/`--popover` = surface, `--primary` and `--brand` = grape accent, `--secondary`/`--muted`/`--accent` = surface-2, `--muted-foreground` = ink-muted, `--border` = line, `--input` = control-line, `--ring` = focus, `--destructive` = danger solid.
- New tokens, all exposed through `@theme inline`: `--stage-{ideation,production,scheduled,publishing,published,failed}-{fill,ink,mark}` (publishing aliases scheduled), `--pillar-1..8` (dots), `--control-line`, `--disabled-{fill,ink,line}`, `--accent-hover` and `--danger-solid-hover` (`color-mix(in oklab, X 86%, ink)`, as in b.html), `--accent-ink`, `--line-strong`, `--surface-2`, danger/warning/success tint, ink and mark.
- `--sidebar-*` and `--chart-1..5` are now defined (they were used but missing; audit §1.1).
- Radius: sm 8, md 12 (controls), lg 22 (cards), xl/2xl/3xl 28 (columns, panels), plus `rounded-control`, `rounded-card`, `rounded-panel`, `rounded-leaf`. `--radius` = 12px for the shadcn calc users.
- Elevation: level 0 flat, `shadow-drag` (1), `shadow-overlay` (2). The legacy `--shadow-soft` maps to none and `--shadow-lift` to overlay.
- Removed: body dot grid, card hover lift, button press scale, the terracotta sidebar bar. The active nav item is surface-2 with accent-ink text (Figma nav item).
- Base layer: `cursor: pointer` on every enabled control and `not-allowed` on disabled ones; a 2 px focus outline with a 2 px offset; `h1` in Parkinsans 700. `animate-spin/pulse/ping/bounce` stop under `prefers-reduced-motion: reduce`.
- `@custom-variant dark` follows the `.dark` class. Before this, Tailwind's `dark:` utilities followed the OS setting, not the theme toggle.
- Fonts: Parkinsans (display) and Rubik (UI) through `next/font/google`, as `--font-parkinsans` and `--font-rubik` on `<html>`.

### Status UI
- `components/shared/stage-glyph.tsx`: seed, sprout, bud, open bud (publishing), bloom and alert circle as inline SVGs, from the b.html motif.
- Publishing: the open bud's sepals breathe 2 x 900 ms (`2 alternate`, as in b.html), then stop. The animation is off under reduced motion. Scheduled shows the closed bud and never animates, so the two states differ in shape, word and motion.
- `StatusChip`: pill, glyph plus word, stage fill and ink. `onFill` draws an outline in the card's ink on a filled card. Lucide stage icons and the publishing `animate-pulse` plus spinning loader are gone.
- `pipeline/shared.ts`: `stageFill`, `stageMark`, `needsFill`. `stageTint` and `formatTint` are removed, and format thumbs are neutral.
- Calendar: month-cell items use the stage fill and glyph, with the stage word for screen readers; the timeline uses the chip; today is an ink circle; "may already be live" uses the warning tokens.
- Studio: the drafts list shows a small chip for every stage. The failed notice uses the failed fill and ink, the ambiguous notice uses the warning tint and ink.
- Ideation: each status column has the seed glyph in the ideation mark (muted when archived). Score chips use the success and warning tints.

### Pipeline board (quiet, DESIGN.md 2026-12-02)
- Columns: surface-2, radius 28, a stage glyph in the mark colour plus the stage word and count in the header, and a 2 px focus-colour ring while a card is dragged over.
- Ordinary cards: plain surface, `line-strong` edge (3.79 / 4.36 against the column), and `ink-muted` on hover and drag (6.25 / 8.61). The stage row is the glyph in the mark colour, the word in ink-muted and the date on the right.
- Failed and Publishing keep the pastel fill. All text on them uses the stage ink, and the chip is outlined.
- The drag overlay uses `shadow-drag` and a -2 deg tilt (none under reduced motion). The drag handle and the actions menu are always visible, not hover-only, and their names include the card title. Publishing cards have no drag handle, because dragging is disabled while they publish.
- Pipeline stat tiles use the stage glyphs.

### Pulse
- "Up next" posts are stage-filled cards: outlined chip, date, title, and platform with format, all in stage ink. This is the small-set rule.
- StatCard numbers use the display face. Panel icons are ink-muted, because the accent is kept for actions.

### Pillars
- `components/shared/pillar-label.tsx`: a pillar dot (colour by position, 8 hues) plus its name, never a fill. Used in the Brand profile editor and the onboarding wizard.

### Accessibility (inside the touched components)
- Button: the default size is 44 px (`h-11`) and lg is 48 px. The focus ring is 2 px with a 2 px offset. Disabled buttons use the disabled tokens instead of opacity. Outline buttons have a 1.5 px control-line border. Destructive buttons use `--destructive-foreground` (white on dark red failed in dark mode before).
- Toggles at 44 px: theme toggle, public menu toggle, sidebar trigger, notifications. The notification count uses the warning tokens at 12 px.
- Copilot: the input keeps the focus outline, delete-chat is always visible, and the user bubble is surface-2.
- Admin console text is at least 12 px: every `text-[9px|10px|11px]` in 41 admin, setup and onboarding files is now `text-xs`. Wide-tracked uppercase eyebrows are now sentence case.
- Public header: with the 44 px toggles it overflowed at 390 px (410 px). It now uses a 16 px mobile gutter, tighter mobile gaps, and no CTA arrow below `sm`, and stays within 390 px.

## Decisions I had to make (not in the sources)
- shadcn `--accent` stays the hover surface (surface-2). B's grape "accent" is `--primary`/`--brand`, and B names that would clash with shadcn ones are spelled `--grape`, `--on-grape`, `--accent-ink` and `--accent-hover`.
- Sidebar = surface, active item = surface-2: taken from the Figma Pulse shot, which tokens-b.json does not state.
- Chart series: `--chart-1` = accent, `--chart-2..5` = the scheduled, published, production and ideation marks (each at least 3:1 on surfaces). `AnalyticsView` still reads `var(--brand)`, which gives the same colour.
- Radius mapping onto Tailwind names: lg = 22 (cards), xl = 28 (columns, panels).
- Pillar colour = position in the brand's pillar list, modulo 8. There is no stored pillar colour.
- Calendar month cells carry the stage word as screen-reader text only (no room for a visible word next to the title). The glyph is the visible non-colour signal.
- Score chip bands: 75 and up success tint, 50 to 74 warning tint, below 50 muted. These are not stage colours.
- Pipeline and Pulse cards show "Instagram, Post" as text instead of two capsule badges (as in the Figma cards).
- Button `sm`, `xs` and `icon` sizes are unchanged (compact desktop controls). Only the default size and the toggles were in scope.

## Contrast (computed by `docs/design/tools/port-contrast.py`, WCAG 2.2)

Values are read from `app/globals.css`. Hover tokens are computed the same way the browser does (`color-mix` in OKLab). Text needs 4.5:1 and non-text needs 3:1.

| Kind | Pair | Used for | Light | Dark | Needs | Result |
|---|---|---|---|---|---|---|
| text | `ink` on `bg` | body text | 14.72 | 16.11 | 4.5 | PASS |
| text | `ink-muted` on `bg` | secondary text, quiet card stage word | 6.74 | 9.14 | 4.5 | PASS |
| text | `accent-ink` on `bg` | links, active nav item | 6.41 | 9.36 | 4.5 | PASS |
| text | `danger-text` on `bg` | error text | 7.57 | 8.54 | 4.5 | PASS |
| text | `ink` on `surface` | body text | 15.25 | 14.40 | 4.5 | PASS |
| text | `ink-muted` on `surface` | secondary text, quiet card stage word | 6.98 | 8.17 | 4.5 | PASS |
| text | `accent-ink` on `surface` | links, active nav item | 6.65 | 8.37 | 4.5 | PASS |
| text | `danger-text` on `surface` | error text | 7.85 | 7.63 | 4.5 | PASS |
| text | `ink` on `surface-2` | body text | 13.66 | 15.18 | 4.5 | PASS |
| text | `ink-muted` on `surface-2` | secondary text, quiet card stage word | 6.25 | 8.61 | 4.5 | PASS |
| text | `accent-ink` on `surface-2` | links, active nav item | 5.95 | 8.82 | 4.5 | PASS |
| text | `danger-text` on `surface-2` | error text | 7.03 | 8.05 | 4.5 | PASS |
| text | `grape` on `bg` | text-brand (Pulse brand name) | 6.41 | 8.04 | 4.5 | PASS |
| text | `grape` on `surface` | text-brand on cards | 6.65 | 7.19 | 4.5 | PASS |
| text | `on-grape` on `grape` | primary button label | 6.65 | 7.83 | 4.5 | PASS |
| text | `on-grape` on `accent-hover` | primary button hover | 7.53 | 8.74 | 4.5 | PASS |
| text | `danger-on-solid` on `danger-solid` | destructive button | 5.38 | 6.36 | 4.5 | PASS |
| text | `danger-on-solid` on `danger-solid-hover` | destructive hover | 6.28 | 7.38 | 4.5 | PASS |
| text | `danger-ink` on `danger-tint` | danger note | 6.61 | 8.03 | 4.5 | PASS |
| text | `warning-ink` on `warning-tint` | may-be-live notice, score 50-74, notification count | 7.15 | 8.98 | 4.5 | PASS |
| text | `success-ink` on `success-tint` | score 75+ | 7.66 | 8.88 | 4.5 | PASS |
| text | `disabled-ink` on `disabled-fill` | disabled button label | 6.25 | 8.61 | 4.5 | PASS |
| text | `bg` on `ink` | calendar today circle | 14.72 | 16.11 | 4.5 | PASS |
| text | `stage-ideation-ink` on `stage-ideation-fill` | stage chip, filled card text | 8.05 | 8.99 | 4.5 | PASS |
| text | `stage-production-ink` on `stage-production-fill` | stage chip, filled card text | 7.14 | 8.46 | 4.5 | PASS |
| text | `stage-scheduled-ink` on `stage-scheduled-fill` | stage chip, filled card text | 7.57 | 8.46 | 4.5 | PASS |
| text | `stage-publishing-ink` on `stage-publishing-fill` | stage chip, filled card text | 7.57 | 8.46 | 4.5 | PASS |
| text | `stage-published-ink` on `stage-published-fill` | stage chip, filled card text | 7.74 | 8.88 | 4.5 | PASS |
| text | `stage-failed-ink` on `stage-failed-fill` | stage chip, filled card text | 6.61 | 8.03 | 4.5 | PASS |
| non-text | `control-line` on `bg` | input and outline button border | 4.08 | 3.47 | 3.0 | PASS |
| non-text | `focus` on `bg` | focus ring | 6.41 | 9.36 | 3.0 | PASS |
| non-text | `stage-ideation-mark` on `bg` | stage glyph on surface | 3.81 | 11.88 | 3.0 | PASS |
| non-text | `stage-production-mark` on `bg` | stage glyph on surface | 3.98 | 9.49 | 3.0 | PASS |
| non-text | `stage-scheduled-mark` on `bg` | stage glyph on surface | 4.03 | 9.14 | 3.0 | PASS |
| non-text | `stage-published-mark` on `bg` | stage glyph on surface | 3.91 | 10.05 | 3.0 | PASS |
| non-text | `stage-failed-mark` on `bg` | stage glyph on surface | 4.97 | 6.79 | 3.0 | PASS |
| non-text | `control-line` on `surface` | input and outline button border | 4.23 | 3.10 | 3.0 | PASS |
| non-text | `focus` on `surface` | focus ring | 6.65 | 8.37 | 3.0 | PASS |
| non-text | `stage-ideation-mark` on `surface` | stage glyph on surface | 3.95 | 10.62 | 3.0 | PASS |
| non-text | `stage-production-mark` on `surface` | stage glyph on surface | 4.13 | 8.48 | 3.0 | PASS |
| non-text | `stage-scheduled-mark` on `surface` | stage glyph on surface | 4.18 | 8.17 | 3.0 | PASS |
| non-text | `stage-published-mark` on `surface` | stage glyph on surface | 4.05 | 8.98 | 3.0 | PASS |
| non-text | `stage-failed-mark` on `surface` | stage glyph on surface | 5.15 | 6.07 | 3.0 | PASS |
| non-text | `control-line` on `surface-2` | input and outline button border | 3.79 | 3.27 | 3.0 | PASS |
| non-text | `focus` on `surface-2` | focus ring | 5.95 | 8.82 | 3.0 | PASS |
| non-text | `stage-ideation-mark` on `surface-2` | stage glyph on surface | 3.53 | 11.20 | 3.0 | PASS |
| non-text | `stage-production-mark` on `surface-2` | stage glyph on surface | 3.69 | 8.94 | 3.0 | PASS |
| non-text | `stage-scheduled-mark` on `surface-2` | stage glyph on surface | 3.74 | 8.61 | 3.0 | PASS |
| non-text | `stage-published-mark` on `surface-2` | stage glyph on surface | 3.63 | 9.46 | 3.0 | PASS |
| non-text | `stage-failed-mark` on `surface-2` | stage glyph on surface | 4.61 | 6.40 | 3.0 | PASS |
| non-text | `line-strong` on `surface-2` | quiet card edge vs column | 3.79 | 4.36 | 3.0 | PASS |
| non-text | `ink-muted` on `surface-2` | quiet card hover/drag edge | 6.25 | 8.61 | 3.0 | PASS |
| non-text | `line-strong` on `surface` | empty-column dashed edge | 4.23 | 4.13 | 3.0 | PASS |
| non-text | `success-mark` on `surface` | brand do icon | 4.05 | 8.47 | 3.0 | PASS |
| non-text | `pillar-1` on `bg` | pillar dot | 4.09 | 7.43 | 3.0 | PASS |
| non-text | `pillar-1` on `surface` | pillar dot | 4.24 | 6.64 | 3.0 | PASS |
| non-text | `pillar-2` on `bg` | pillar dot | 4.10 | 7.38 | 3.0 | PASS |
| non-text | `pillar-2` on `surface` | pillar dot | 4.25 | 6.60 | 3.0 | PASS |
| non-text | `pillar-3` on `bg` | pillar dot | 4.03 | 7.50 | 3.0 | PASS |
| non-text | `pillar-3` on `surface` | pillar dot | 4.18 | 6.71 | 3.0 | PASS |
| non-text | `pillar-4` on `bg` | pillar dot | 3.91 | 7.67 | 3.0 | PASS |
| non-text | `pillar-4` on `surface` | pillar dot | 4.05 | 6.85 | 3.0 | PASS |
| non-text | `pillar-5` on `bg` | pillar dot | 3.63 | 8.21 | 3.0 | PASS |
| non-text | `pillar-5` on `surface` | pillar dot | 3.77 | 7.34 | 3.0 | PASS |
| non-text | `pillar-6` on `bg` | pillar dot | 3.63 | 8.15 | 3.0 | PASS |
| non-text | `pillar-6` on `surface` | pillar dot | 3.76 | 7.28 | 3.0 | PASS |
| non-text | `pillar-7` on `bg` | pillar dot | 3.73 | 7.97 | 3.0 | PASS |
| non-text | `pillar-7` on `surface` | pillar dot | 3.86 | 7.12 | 3.0 | PASS |
| non-text | `pillar-8` on `bg` | pillar dot | 3.94 | 7.64 | 3.0 | PASS |
| non-text | `pillar-8` on `surface` | pillar dot | 4.08 | 6.83 | 3.0 | PASS |
| non-text | `stage-scheduled-ink` on `stage-scheduled-fill` | outlined chip on a filled card | 7.57 | 8.46 | 3.0 | PASS |
| non-text | `stage-failed-ink` on `stage-failed-fill` | outlined chip on a filled card | 6.61 | 8.03 | 3.0 | PASS |

72 pairs, 0 failing. accent-hover light #683ba9 dark #c4aaf7; danger-solid-hover light #b23028 dark #f8827a.

Lowest text pair: 5.38 (danger-on-solid on danger-solid). Lowest non-text pair: 3.10 (control-line on dark surface).

## Verification

| Check | Result |
|---|---|
| `npm run typecheck` | 0 errors |
| `npm run lint` | 0 errors, 21 warnings (same as the baseline; none new) |
| `npm test` | 86 passed |
| `npm run build` | passes. Only warning: "Failed to find font override values for font `Parkinsans`" (next/font has no metrics for it; harmless) |
| Local Convex | `npx convex dev` started against the anonymous local deployment (127.0.0.1:3212); no login prompt. `convex/_generated` was byte-identical before and after |
| Admin login | **Blocked.** The local deployment already has an owner, and `ADMIN_SIGNUP_KEY` is set, so a new account needs the key. Two private requests for the local owner login got no answer. I did not read the key from the Convex env, because that is a secret. |

Screenshots (`docs/design/port-shots/`):
- `landing-1440-light.png`, `landing-1440-dark.png`, `landing-390-light.png`, `landing-390-light-menu.png`: taken with Convex stopped. With Convex running, `/` crashes (see the first follow-up).
- `landing-error-1440-light.png`, `landing-error-1440-dark.png`, `landing-error-390-light.png`: `/` with Convex running, signed out. This is the pre-existing crash.
- `admin-gate-1440-light.png`, `admin-gate-1440-dark.png`, `admin-gate-390-light.png`, `admin-gate-focus-1440-{light,dark}.png`: Pulse, Ideation, Studio, Pipeline, Calendar, Analytics and Copilot all render this sign-in card when signed out (checked per route by its h1). I kept one set instead of seven identical copies.
- Not captured: the signed-in Pulse, Ideation, Studio, Pipeline, Calendar, Analytics and Copilot screens.

Click-through (Playwright, Chromium 1255):
- Gate, Light and Dark: Tab moves email, password, Sign in, "Add admin", and every stop shows a visible focus indicator. Empty submit shows native validation on 2 fields. A wrong login shows "Wrong email or password." "Add admin" switches to "Create your admin account" with 4 fields. 0 page errors.
- Landing, 1440 Light/Dark and 390: the theme toggle switches the `.dark` class both ways. The 390 menu toggle opens 8 links and closes. 0 page errors with Convex stopped.
- Fonts in use: body Rubik, h1 Parkinsans. Body background is a flat colour (`background-image: none`).

## Delivery Gate (antislop), run on the running app

Scope: what could run (landing, admin gate). The signed-in admin screens are judged from code and marked so.

### Block 1: Hard Gate

| Item | Result | Evidence |
|---|---|---|
| R-02 em dash | **FAIL (landing, out of scope)** | 23 em dashes in landing copy (hero H1, body, footer). Landing copy is out of scope for this port and listed as a follow-up. Em dashes in the lines I touched were removed (Pipeline notice and toast, Calendar sheet, Publish panel, Copilot intro, onboarding pillars). |
| R-03 mobile | **FAIL (landing, pre-existing)** | 390 px: `scrollWidth` 489. Cause: the marketing analytics mock card (audit HIGH 1; it was 481, and Rubik's wider metrics add 8 px). The header I touched now fits within 390. Admin gate at 390: no overflow. Button default and toggles are 44 px. |
| R-17 numbers | PASS (no new numbers) | The port adds no numbers. The landing sample prices and the "+24%" remain a known follow-up (audit HIGH 6). |
| R-18 testimonials | PASS | none |
| R-23 assets | PASS | Glyphs come from the approved motif. No new logo, avatar or photo. |
| R-24 nav | PASS (in scope) | Nav is unchanged. The footer "Privacy" and "Terms" `#` links are a known follow-up. |
| R-25 contrast | PASS | 72 token pairs, 0 failing (table above). On stage fills, all text uses the stage ink. Muted text no longer uses opacity in the touched files. |
| R-26 dead controls | PASS (in scope) | The Publishing drag handle (it did nothing) was removed. Every touched control has an action. |
| R-27 states | PASS (code) | Pipeline: loading skeleton, empty column ("Drop items here"), failed card with error text. Ideation: empty column. Pulse: empty "Up next". Not seen live (admin blocked). |
| R-28 FAQ | n/a | not touched |
| R-32 keyboard and focus | PASS on gate, code-only on admin | Gate tab order and focus checked live. Pipeline cards keep dnd-kit `KeyboardSensor` and a focusable handle; not run live. |
| R-33 patching | PASS, with a note | Features are written in source. The 12 px sweep was a one-off, committed class rename (`text-[9-11px]` to `text-xs`), not a runtime patch. |
| R-34 theme breaks | PASS on landing and gate | Both modes checked live. Admin screens not seen. |
| R-35 verify | **FAIL (blocked)** | The build ran and the gate and landing were clicked through. The signed-in admin screens could not be opened without the owner login, so the click-through of Pulse, Ideation, Studio, Pipeline, Calendar, Analytics and Copilot is missing. |
| R-36 claims | PASS | none added |
| R-37 direction | PASS | DESIGN.md direction B, quiet board decision applied |
| R-38 content | PASS | no content invented |
| R-39 semantics | PASS (in scope) | Base `cursor: pointer` and `not-allowed`. Icon buttons have names that include the item. Hover-only controls were made visible. Reduced motion stops the utility loops and the publishing breathe. |
| R-40 performance | PASS | Fonts self-hosted by next/font; no new media; no numbers measured or claimed |

### Block 2: Purpose-Gate
| Item | Result | Reason |
|---|---|---|
| R-01 colour | PASS | Pastel is stage and pillar coding only. Grape is the one action colour. |
| R-04 icons | PASS (stages) | Stage icons are the motif glyphs. Lucide stays for generic actions (menu, delete, drag); its wider use is a follow-up. |
| R-06 typography | PASS | Parkinsans and Rubik, reason written in `layout.tsx`. Admin eyebrows are no longer wide-tracked caps. The gate "ADMIN" label remains (follow-up). |
| R-07 background | PASS | dot grid removed |
| R-09 badges | PASS | Stage chips are real states. Two capsule badges per pipeline card became one text line. |
| R-12 shadow | PASS | Three levels; card hover lift and pipeline card `shadow-sm` removed |
| R-19 motion | PASS | Publishing breathes 2 x 900 ms, then stops; reveal and transitions remain; no endless loops under reduced motion |
| R-10, R-13, R-14, R-22 | PASS | unchanged or not used |

### Block 3: Liveliness
Dials ENERGY 2 / RHYTHM 2 / MOTION 2 (DESIGN.md): YES. Focal point: the Failed card on Pipeline and the filled "Up next" cards on Pulse (code). One accent: grape on primary actions, focus and selection: YES. Motif: the stage glyphs: YES. Design Read: DESIGN.md: YES.

### Block 4: Craftsmanship
C-1 to C-5: PASS (decisions above). R-11 radius: PASS (8/12/22/28, pills only on chips and counts). R-21: both modes ship. R-29: PASS, with a written system (neutral base, one accent, stage and pillar coding). R-31: PASS (Decisions).

**Gate result: FAIL. Not deliverable as finished.**
- R-35 is blocked: the signed-in admin screens were not seen in a browser.
- R-02 and R-03 fail on the landing page. Both are known items that the brief puts out of scope.

The token layer, contrast and the parts that could run pass. To clear R-35, sign in on the local app and re-run the screenshots (script: `docs/design/tools/port-contrast.py` for contrast; screenshot steps in this log).

## Follow-ups
1. **Landing crashes for signed-out visitors when Convex is up (HIGH, pre-existing).** `app/(public)/layout.tsx` wraps `StoreProvider`, and `StoreProvider` runs the admin-only `accounts:list` query (`components/templates/personal-brand/shared/store.tsx:96`). That throws "Harus login sebagai admin." and shows the global error page ("Aplikasi error"). The query should be skipped unless the visitor is an admin.
2. Run the admin screenshots and click-through once someone can sign in locally (Pulse, Ideation, Studio, Pipeline, Calendar, Analytics, Copilot; 1440 Light/Dark, 390 Light).
3. Landing copy: 23 em dashes, `#` footer links, unlabelled sample prices and the "+24%".
4. Landing 390 px overflow from the marketing analytics card (`components/marketing/Analytics.tsx`).
5. Status colours outside stages still use the raw palette: account connection (`AccountsView.tsx`), inbox sentiment (`InboxView.tsx`), admin-panel blocks (`_shared/admin-panel/ui/tones.ts`, analytics, audit-log, webhooks, ai-config seed), OAuth callback, setup health.
6. Inputs (`components/ui/input.tsx`) are 36 px tall; Button `sm`, `xs` and `icon` and the pipeline card action buttons (32 px) are below 44 px.
7. The admin gate's "ADMIN" uppercase tracked label and the Indonesian strings (gate, global error page, server error messages).
8. The published "bloom" moment (300 ms) is not implemented: the app has no reliable "just published" signal on screen yet.
9. `BrandHead` overrides `--brand` with the owner's `brandColor` and does not check contrast.
10. `AnalyticsView` can switch from `var(--brand)` to `var(--chart-1..2)`.
11. Lucide is still used for generic icons across the app (R-04 review), including Sparkles on Copilot and AI items.
