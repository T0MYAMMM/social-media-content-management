# Figma build brief: Cadence design system (direction B, Seed to Bloom)

Owner decisions: new Figma file named "Cadence Design System" in the owner's Drafts; light and dark modes; deliver the library plus two sample screens (Pulse, Pipeline). Antislop mode: during.

## Read first

1. `DESIGN.md` (repo root): rules and the chosen direction.
2. `docs/design/directions/tokens-b.json`: every value. `docs/design/directions/b.html` and `b-1440-*.png`: how they look together. `docs/design/directions/README.md`: the Delivery Gate notes for B.
3. `docs/design/audit.md` §1.3 and §4: the Cadence-specific components and states, ranked.
4. `.claude/skills/antislop/SKILL.md` and `antislop-ui/SKILL.md`.
5. Figma skills, in this order: `figma:figma-use` (before any `use_figma` call), `figma:figma-generate-library`, then `figma:figma-generate-design` for the screens.

## Build order

1. **Variables.**
   - Collection `primitives`: OKLCH-derived hex from tokens-b.json.
   - Collection `semantic` with modes Light and Dark: bg, surface, surface-2, line, line-strong, ink, ink-muted, accent, accent-ink, danger, warning, success, error-text, and the stage set `stage/{ideation,production,scheduled,published,failed}/{fill,ink,mark}`. Add `pillar/1..8` as dot colours only.
   - Collections for spacing, radius (sm 12, md 22, lg 28, pill, leaf 28/8) and motion durations as number variables.
2. **Styles.**
   - Text styles: Parkinsans display/title, Rubik body/caption, at the sizes in tokens-b.json.
   - Effect styles: elevation levels 0 to 2 only.
3. **Foundations pages.** Colour (with contrast ratios from `contrast-b.csv`), Type, Radius and elevation, and Motif: the four growth glyphs, seed, sprout, bud and bloom, as components.
4. **Components.** Use variants and bind every fill, stroke, radius and spacing to variables. No raw hex.
   - Stage chip: 5 stages × default/hover.
   - Pillar tag: dot + label.
   - Button: primary, secondary and danger × default, hover, focus, disabled. Minimum height 44.
   - Input: default, focus, error and disabled, with label and help text.
   - Card: plain and stage-filled.
   - Pipeline card: each stage, plus publishing (animated note) and failed with Retry.
   - Pipeline column header.
   - KPI tile: default and focal with leaf corner.
   - Tabs.
   - Sidebar nav item: default, active, with count.
   - Calendar day cell: empty, today, with 1–3 posts.
   - Avatar: initials.
   - Toast: success, error, "May already be live".
   - Dialog.
   - Empty state.
   - Copilot message bubble: user and assistant.
5. **Sample screens, 1440 wide, Light and Dark.** Build them only from library instances.
   - **Pulse:** focal KPI tile with the week line, three KPI tiles, due-today list.
   - **Pipeline:** four stage columns with a realistic load of about 40 cards, to test the open risk in DESIGN.md.
   - Add one 390 px Pulse frame.
   - Numbers come from `convex/seed.ts` or are marked `[REAL DATA]`.

## Rules

- Pillars are a dot plus label, never a fill.
- Colour is never the only stage signal: every stage has a glyph and a label.
- Leaf corner on the focal KPI tile and the empty state only.
- No new logo mark: the wordmark is "Cadence" in Parkinsans.
- No photos of people.
- Do not edit app code. Do not commit or push.

## Done means

- Every node in the components and screens has its fills and strokes bound to variables.
- The light/dark mode switch works on both screens.
- The antislop Delivery Gate has been run.
- Report back: the file link, page list, component count, any unbound nodes, and the Pipeline-density verdict with a screenshot.
