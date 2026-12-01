# QA review: Cadence Design System (Figma), direction B

- File: https://www.figma.com/design/qvkwKpB0ZhshFQbrYNAp2G (fileKey `qvkwKpB0ZhshFQbrYNAp2G`)
- Reviewed: 2026-12-02. Read-only: nothing in the Figma file or in app code was changed.
- Inputs: `docs/design/figma-brief.md`, `DESIGN.md`, `docs/design/directions/tokens-b.json` and `contrast-b.csv`, `.claude/skills/antislop/SKILL.md` (Delivery Gate), `antislop-ui`, `antislop-human`, `convex/seed.ts`, `/home/t0myam/.cache/uiux-drive-kb/build/root/standards.tokens.json` (contrast 4.5 / 3 / 3, target 44, motion).
- Figma calls: 19 (1 create_session, 12 use_figma read scripts, 6 get_screenshot). No writes.
- Antislop mode: during (not asked again).

## How the checks were run

- **Contrast.** A read script walked every visible node on the 4 Components pages, Screens / Pulse and Screens / Pipeline (about 3,100 visible nodes). For each TEXT node, icon (vector, or ellipse/rectangle up to 24 px) and stroke it resolved the bound variable through the alias chain to hex, once per mode, composited paint and node opacity over the nearest filled ancestors, and computed the WCAG 2.2 relative-luminance ratio in code. Thresholds: 4.5 text (3 for large: 24 px, or 18.66 px bold), 3 icons and strokes. Screens are tested in the mode their frame sets (Light frames in Light, Dark frames in Dark). Component pages are tested in both modes. Where a component's root has no fill, it is tested on the semantic `bg` of that mode (its real host), not the canvas.
- **Binding.** The same pass flagged any solid fill or stroke with no bound variable, any corner radius, padding or gap with no bound variable, and any text node with no text style. It also read `explicitVariableModes` on every top-level frame.
- **Targets and states.** Component-set variant sizes, instance sizes on screens, variant-property lists (states that exist), and where each focus ring is drawn.
- **Screenshots.** Pulse 1440 Light and Dark, Pipeline filled Light and Dark, Pipeline quiet Light and Dark (all viewed).
- **Not covered.** Foundations / Colour, Type, Radius and Cover pages were not scanned for binding or contrast (they are documentation pages; the brief's contrast and binding requirement names components and screens). Stroke-weight bindings and per-segment text colours were not checked.

## Findings

### HIGH (blocks shipping)

1. **HIGH, Calendar day cell has no Focus or Hover state.** Node `11:90` (Calendar day cell). Variant property `State` has only Empty, Today, 1 post, 2 posts, 3 posts (5 variants, 156×124). A calendar cell is a control (select a day, open posts). The brief says every interactive component needs a visible focus state, and the Hard Gate asks for a visible focus state and hover/active/disabled states (R-32, R-39). Button (`6:53`), Input (`6:77`), Tab item (`6:97`) and Sidebar nav item (`11:29`) do have Focus. Fix: add `State=Focus` (2 px ring, 2 px offset, same recipe as Sidebar nav item `11:23`) and `State=Hover`, for at least Empty and 1 post, and re-publish the set.

2. **HIGH, Pipeline card has no Focus, Hover or Dragging state.** Node `8:302` (Pipeline card, 10 variants: Stage × Tone only). The board copy says "Drag a card to move it" (`13:76`), so the card is interactive, and a keyboard user has no visible focus on it. Only the Retry button inside the Failed card has focus (via Button). The build log admits the missing Dragging variant. R-32 and R-39 are Hard Gate. Fix: add `State` = Default, Hover, Focus, Dragging (Dragging uses `elevation/1-drag`) to both Tones, and describe the keyboard move in the component description.

3. **HIGH, Pipeline board data is partly invented and contradicts Pulse (R-17, R-38).** Nodes `13:2`, `13:628`, `14:1089`, `14:1556`. The brief allows numbers only from `convex/seed.ts` or marked `[REAL DATA]`. The seed has 14 items (4 ideation, 3 production, 3 scheduled, 4 published) and one header note says the other 26 cards reuse seed titles. Evidence beyond titles that is not in the seed and not tagged on any card:
   - Scheduled dates Sat 5 Dec, Sun 6 Dec, Mon 7 Dec, Tue 8 Dec, Wed 9 Dec, Thu 10 Dec; published dates 16, 13, 11, 9, 6 and 4 Nov (the seed has offsets 4, 6, 9, 12 days = 27, 25, 22, 19 Nov).
   - A **Failed** card, "Threads vs IG thread, Was due Tue 1 Dec". In `convex/seed.ts:116` that post is `stage: "scheduled"`, offset -3 (Fri 4 Dec), and Pulse (`12:19`, same file) shows it as Scheduled, Fri 4 Dec, with "Nothing is due today". The two screens contradict each other.
   - Column counts 12 / 9 / 9 / 10; the same title appears in several columns ("3 morning habits that doubled my output" in Ideation, Production and Published; "The content calendar I wish I had at the start" in Ideation and Production).
   The build log scores R-38 PASS on the strength of the header note, which covers titles only. Fix: tag the synthetic content on the board (a visible "[SYNTHETIC FOR DENSITY TEST]" on the Failed card and the invented dates, or replace invented dates with "No date yet"), do not reuse one title in three columns, and make the Failed card a different post from the one Pulse shows as Scheduled.

4. **HIGH, the filled Pipeline board has no focal point, so Delivery Gate Block 3 fails for it (the log says PASS).** Nodes `13:2` (Light), `13:628` (Dark). Gate rule: a "no" in Block 3 means do not deliver. The only card that needs action, Failed `I13:333` (Light) / `I13:665` (Dark), differs from its neighbours by hue, not lightness: Failed fill `#ffe6e4` vs Scheduled fill `#cef0fe` is 1.01:1, vs Production `#ffe2ca` 1.04:1 (Light). In Dark, Failed `#efbcb9` vs Production `#e9c2a4` is 1.01:1. The log's own verdict says the same ("only slightly louder than its 39 neighbours") yet records "One focal point per screen: YES" and "Gate result: PASS". Fix: ship the quiet variant (see Pipeline section) or, if the filled board stays, keep the fill on Failed and Publishing only, and correct the log's gate line.

### MEDIUM

5. **MEDIUM, disabled states fall below 4.5:1.** WCAG 1.4.3 exempts inactive controls, but the antislop gate (R-25) has no such carve-out and the brief singled out disabled states. Computed (Light / Dark):
   - Button Primary disabled label `on-accent@0.45` on accent: `6:12`, `6:20`: 2.58 / 2.40.
   - Button Secondary disabled `ink@0.45` on surface: `6:28`, `6:36`: 2.73 / 4.01.
   - Button Danger disabled `on-solid@0.45` on danger: `6:44`, `6:52`: 2.10 / 2.29.
   - Input disabled label `ink@0.60` on bg: `6:73`: 4.13 / 6.40. Help text `ink-muted@0.60` on bg: `6:76`: 2.73 / 4.05. Placeholder on surface-2: `6:75`: 2.64 / 3.95.
   Fix: lift disabled text to at least 4.5:1 (use a dedicated `ink-disabled` token, or 0.7 opacity for text with the fill dimmed separately) and keep the "reason next to it" rule from the Button description.

6. **MEDIUM, Stage chip and Pillar tag are 28 px tall, and the chip has a Hover state.** Nodes `8:159` (24 variants, 28 px) and `8:187` (8 variants, 28 px); 80 chip instances on the Pipeline board (for example `I13:90;8:233`, 93×28) and 9 on Pulse. A Hover variant implies the chip is clickable; the brief requires 44×44 for chips that act as buttons. On a card, the chip duplicates the column header and is not a control. Fix: decide. If the chip is a label, delete `State=Hover` and say so in the description. If it filters, give it a 44 px hit area.

7. **MEDIUM, the quiet card drops the written stage label.** Variants `Tone=Quiet` of `8:302`, board frames `14:1089`, `14:1556`. The brief rule is "every stage has a glyph and a label". On the quiet card the stage is a 14 px glyph in the mark colour (ratio 3.53 to 4.18 Light) and the label exists only in the column header, so a card seen outside its column loses it. Fix: keep a 12 px caption with the stage name next to the glyph (no pill), or state in the component that Quiet cards are only valid inside a stage column.

8. **MEDIUM, Dark filled cards are the brightest objects on the screen.** Dark stage fills have relative luminance 0.58 to 0.64 against a page at 0.008 (10.8 to 11.9:1 against `bg`). On `13:628`, 38 filled cards compete with the grape primary button (`#be9df7`, `Add an idea`) and with all text. Same effect on Pulse Dark `12:220`, where the three "Due next" cards are bright blue slabs. Direction B chose "pastel stays in dark"; the Pipeline test shows the cost. Fix: ship the quiet variant for full boards (Pipeline finding below); keep filled cards for Pulse's short list only if the owner accepts the brightness.

9. **MEDIUM, screens are not built only from library instances.** Brief: "Build them only from library instances." Outside any instance: 15 text nodes on Pulse (`12:92` page title, `12:93` date, `12:180` and `12:181` "Due next" panel, `12:219` footnote, and the same on the Dark and 390 frames), 6 on Pipeline (`13:75` title, `13:76`, `13:79`, and Dark `13:633`, `13:634`, `13:636`). The page header, section panel and note are raw frames. Fix: add Page header and Panel components (with Title, Subtitle, Note text properties) and swap them in.

### LOW

10. **LOW, focus rings are raw effects with raw spreads.** Button variants `6:9`, `6:17` etc., Sidebar nav item `11:23`, `11:25`, Tab item `6:94`: two DROP_SHADOW effects (spread 4 and 2), colour bound, no `effectStyleId`. Fix: publish an effect style `focus-ring` and apply it so the ring can change in one place.

11. **LOW, latent trap: `ink-muted` on a stage fill fails in Dark.** Computed: ink-muted `#aabdb2` on the five Dark stage fills is 1.18 to 1.30:1 (Light passes at 5.65 to 6.07). The file avoids it today (all pastel-card text uses stage ink; the scan found no failing pair), but nothing in the tokens prevents it. Fix: add one line to the Colour page and to the Card description: text on a stage fill uses `stage/*/ink` only.

12. **LOW, Secondary button border on tinted surfaces in Dark is under 3:1.** `8:300` and `I13:665;8:300` (on Failed fill) 2.33; Toast action `10:195` (on danger tint) 2.33; `10:205` (warning tint) 2.55. The button's own surface fill is 9.65 to 10.56:1 against those tints, so the control is still identifiable (WCAG 1.4.11 is met by the fill). Already acknowledged in the build log; recorded here only for completeness.

13. **LOW, component pages have no mode host.** Variant frames on `2:183` to `2:186` and the `Doc/*` frames have no fill, so they sit on the canvas. Switching the page to Dark does not change what they sit on, so Dark variants (On-card chips `8:19`, Doc text `6:3`, Input Disabled `6:73`) show ink on a light canvas and cannot be reviewed in Dark. Their real rendering in Dark is fine (the same instances pass on the Dark screens). Fix: put each set in a section frame bound to `bg`.

14. **LOW, quiet card edges are faint.** White card on `surface-2` column is 1.12:1 (Light); Dark `surface` on `surface-2` is 1.05:1. The 1 px `line` border is 1.26 (Light) and 1.55 (Dark). Text identifies the card, so this is not a text failure, but the card is a drag target. Fix: use `line-strong` on the hovered or focused card only, and keep an 8 px gap.

15. **LOW, sidebar account avatar is 32×32.** `I12:20;11:137`, `I12:221;11:137`, `I13:3;11:137`. If the account row opens a menu, the target is under 44. The brief does not say whether it is interactive. Fix: size the row to 44 or document it as non-interactive.

16. **LOW, Pulse focal tile is differentiated by width and the week stem only.** `12:100` (440×208 vs 216 wide for the other three). The big number "3" is the same size as "7", "9" and "15.6K". It is still the clear focal point of the screen (top-left, widest, leaf corner, stem), so this passes Block 3; a larger number on the focal tile would match "display face for big numbers".

17. **LOW, scope not covered.** Foundations pages and Cover were not scanned; stroke-weight bindings, effect spread bindings and per-segment text colours were not checked. The build log's claim of 0 unbound nodes across 10 pages is confirmed by this review for the 6 pages and 4 Pipeline/Pulse frame sets that were scanned.

## Cleared (checked, no finding)

- **Week stem vector** `I12:100;10:129;3:41`: the scan flagged fill `stage/scheduled/fill` on surface at 1.20:1, but the vector also has a bound 2.88 px stroke (scheduled mark on surface, 4.18:1). The outline carries the shape. Not a failure.
- **Text contrast on screens.** Zero failing text pairs on Pulse Light/390, Pulse Dark, Pipeline Light/Dark, Quiet Light/Dark. Lowest text ratio on screens: 5.95 (Light, nav `I12:20;11:98;11:18`) and 7.83 (Dark, `I12:229;6:6`). Lowest on stage fills: Light 6.61 (Failed ink on fill, `8:298`), Dark 8.03 (Failed). Chips in Dark: stage ink on stage fill 8.46 to 8.99 (Standalone and On card).
- **Icons.** Lowest icon ratio, Light 3.53 (stage mark on a column, `I8:193;3:3`); Dark 4.13 (`I10:129;3:35`, KPI week stem on surface) and 8.03 on the Pipeline board. All at or above 3.
- **Input border** `line-strong`: 4.08 / 4.13 on `bg`. **Focus ring** (CSV, reconfirmed by hex): 6.41 to 6.65 Light, 8.37 to 9.36 Dark. **Error text:** 7.57 Light, 8.54 Dark on `bg`.
- **Variable values** match tokens-b.json and contrast-b.csv hexes for all 50 semantic tokens in both modes (spot-compared against the CSV).
- **No gradients, images or glow anywhere** (`GRADIENT`/`IMAGE` fills: 0). No em or en dashes in any text node (0 across all scanned pages).
- **Shadows:** only `elevation/*` styles on Toast (`10:183`, `10:187`, `10:197`) and Dialog (`10:211`). No shadow on any screen node.
- **390 frame** `12:243`: 100 visible nodes, 0 extend beyond the frame edge, frame clips content, 0 fixed-width text.
- **Motion tokens** (`duration/*`: 100, 180, 280, 150, 300, 900): inside standards (micro 100, short 150 to 200, UI range 100 to 400, max 1000); Publishing loops twice and stops (description on glyph set `3:33`).

## Check 1: contrast results by area

| Area | Mode(s) tested | Text fails | Icon fails | Stroke fails |
|---|---|---|---|---|
| Components / Stage | Light, Dark | 0 in Light. Dark: On-card chips only when previewed on the canvas (finding 13) | same artefact | `8:300` 2.33 (finding 12) |
| Components / Controls | Light, Dark | Disabled only (finding 5) | 0 | 0 real (Dark focus and error borders pass on `bg`/`surface`) |
| Components / Surfaces | Light, Dark | 0 | 1 cleared (week stem, outline carries it) | `10:195`, `10:205` (finding 12) |
| Components / Navigation | Light, Dark | 0 | 0 | 0 |
| Screens / Pulse (3 frames) | Light, Dark | 0 | 0 real | 0 |
| Screens / Pipeline filled | Light, Dark | 0 | 0 | `I13:665;8:300` 2.33 (finding 12) |
| Screens / Pipeline quiet | Light, Dark | 0 | 0 | 0 |

## Check 2: binding

- Unbound solid fills, strokes, corner radii, padding, gaps, text styles, text fills: **0** on Components / Stage, Controls, Surfaces, Navigation, Pulse (3 frames), Pipeline (4 frames) and the verdict note. Caveat: in the Controls pass the standalone Tabs component `6:98` threw a read error on a mixed stroke-weight value and was skipped by the script (its child Tab item set `6:97` was scanned and is clean). The Controls pass also used the page canvas as the fallback background, so its Dark results for transparent-root components were not used as-is: I re-derived the disabled, error and focus pairs by hand against the real `bg`/`surface` hexes (finding 5, "Cleared").
- Spacing, radius and motion variables exist: spacing 16 (including `space/28`, `size/target` 44), radius 6 (12, 22, 28, 999, leaf 28 and 8), motion 6. The leaf corner node radii are `28/8/28/8` (`12:100`, `10:126`, `10:223`), bound.
- Dark screens switch mode correctly: `12:220` `semantic=Dark`, `13:628` `semantic=Dark`, `14:1556` `semantic=Dark`; Light frames set `semantic=Light`. The Dark frames contain **0** unbound fills, so no hard-coded dark colours. Component pages set no explicit mode (default Light) and have no fills to switch (finding 13).
- Open: effect spreads, stroke weights not checked (finding 17).

## Check 3: targets and states

| Component | Smallest size found | Result |
|---|---|---|
| Button (24 variants) | 127×44 (sm), instances 69×44 on 390 | PASS, 44 |
| Input field | 320×44 in every state (set is 92 tall with label and help) | PASS |
| Tab item | 67×47; Tabs 267×48 | PASS |
| Sidebar nav item | 216×44 | PASS |
| Calendar day cell | 156×124 | PASS size, FAIL states (finding 1) |
| Pipeline card | 245×106 | PASS size, FAIL states (finding 2) |
| Stage chip / Pillar tag | 28 high | See finding 6 |
| Avatar sm | 32×32 | See finding 15 |

States the brief asks for, and what exists:

| State | Present | Missing |
|---|---|---|
| Button default, hover, focus, disabled × primary, secondary, danger | all 24 | none |
| Input default, focus, error, disabled, with label and help | all 4 | none |
| Tab item focus, Sidebar nav item focus | yes (`6:94`, `11:23`) | none |
| Calendar day cell focus | no | finding 1 |
| Pipeline card focus, hover, dragging | no | finding 2 |
| Toast: success, error, May already be live | all 3 | none |
| Dialog, Empty state, Loading state | yes | none |

## Check 4: spec coverage

Every component in the brief exists (component sets 15, standalone 6): Stage chip (6 stages incl. Publishing, 24 variants), Pillar tag (8, dot plus label), Button, Input, Card (Plain, Stage-filled), Pipeline card (each stage, Publishing, Failed with Retry now), Pipeline column header (4), KPI tile (Default, Focal with leaf), Tabs, Sidebar nav item (Default, Active, Focus, Count on/off), Calendar day cell (Empty, Today, 1 to 3 posts), Avatar (initials), Toast (3), Dialog, Empty state, Copilot message (User, Assistant). Foundations pages: Colour, Type, Radius & elevation, Motif (glyph set has seed, sprout, bud, bud open, bloom, alert; brief asked for four growth glyphs, so it is a superset). Variables: primitives, semantic (Light, Dark, 50), spacing, radius, motion; 12 text styles, 3 effect styles (elevation 0 to 2). Screens: Pulse 1440 Light and Dark, Pulse 390 Light, Pipeline 40 cards Light and Dark, plus the quiet alternative.

Gaps (all listed above): Calendar cell and Pipeline card states (findings 1, 2), screens not instance-only (finding 9). The title style is Rubik SemiBold (tokens-b.json), not Parkinsans as the brief says; the log records the decision and the token file wins, so it is not a finding.

## Check 5: antislop

**Delivery Gate, run on the Figma output**

| Block | Item | Result | Evidence |
|---|---|---|---|
| 1 | R-02 em dash | PASS | 0 em or en dashes in every scanned text node |
| 1 | R-03 mobile | PASS | `12:243`: 0 of 100 nodes overflow, clips content, 0 fixed-width text |
| 1 | R-17 numbers | **FAIL** | Pulse numbers trace to the seed (3, 7 = 4 + 3, 9 unread, 15.6K = 12,480 + 3,120; `convex/seed.ts:47,57`). Pipeline dates and Failed state do not (finding 3) |
| 1 | R-18 testimonials | PASS | none |
| 1 | R-23 assets | PASS | wordmark "Cadence" in Parkinsans, no logo mark, initials avatar "CS", handle `@cadence.studio` matches `convex/seed.ts:44`, no photos |
| 1 | R-24 nav | PASS (not re-derived) | labels match the log's nav-config source; I did not reopen `nav-config.ts` |
| 1 | R-25 contrast | PASS for enabled text; disabled flagged | finding 5 |
| 1 | R-26 dead controls | PASS (design file) | every button carries an action label |
| 1 | R-27 empty, loading, error | PASS | Empty state `10:222`, Loading state `10:230`, Toast error `10:187`, Failed card |
| 1 | R-28 FAQ | PASS | none |
| 1 | R-32 keyboard and focus | **FAIL** | Calendar cell and Pipeline card have no focus (findings 1, 2) |
| 1 | R-33 patching | n/a | design file |
| 1 | R-34 theme breaks | PASS | all screens viewed in Light and Dark, no layout or style break |
| 1 | R-35 verify | PASS (design file) | screenshots viewed for 6 frames |
| 1 | R-36 fabricated claims | PASS | none |
| 1 | R-37 direction | PASS | direction B, dials 2/2/2 in DESIGN.md |
| 1 | R-38 fabricated content | **FAIL** | finding 3 |
| 1 | R-39 semantics and affordances | **FAIL** | hover/focus missing on cell and card; chip hover on a non-control (findings 1, 2, 6) |
| 1 | R-40 performance | PASS | no media |
| 2 | R-01 gradients, glow | PASS | 0 gradient fills |
| 2 | R-04 icons | PASS | glyphs are the stage motif; alert glyph only for Failed |
| 2 | R-09 badges | WARN | on a filled card, the chip repeats the column header (stage said 3 times); it passes on function, and is part of why quiet is the better board |
| 2 | R-12 shadow | PASS | only Toast and Dialog |
| 2 | R-13 glow | PASS | none |
| 2 | R-14 identical cards | PASS | one focal KPI tile and three plain ones (finding 16) |
| 2 | R-19 animation | PASS | durations 100 to 300 ms, one 900 ms loop capped at two cycles |
| 2 | R-22 illustrations | PASS | motif only |
| 3 | Focal point per screen | Pulse YES, Pipeline filled **NO**, Pipeline quiet YES | finding 4 |
| 3 | Dials, whitespace, one accent, motif | YES | grape only on primary button, focus, selected tab, active nav; seed-to-bloom motif |
| 4 | C-4 resilience, R-21 dark, R-29 palette, R-11 radius | PASS | both modes built; 5 stage hues plus 8 pillar dots by owner decision (DESIGN.md); radii 12, 22, 28, leaf, pill with jobs |

Gate result: **FAIL** until findings 1 to 4 are fixed.

**Slop-pattern scan**

- Uniform radius: no. Radii are 12 / 22 / 28 / leaf 28:8 / pill 999, used by role.
- Shadow on everything: no. Shadows only on Toast and Dialog (effect styles) and focus rings.
- Glow, gradients, images: none.
- Decorative pastel with no job: stage fills are coded, but on the filled Pipeline board the fill repeats what the column already says (finding 4, 8). Pulse's three "Due next" cards are all Scheduled blue, which adds no information inside a list titled Due next (finding 16).
- Fake data: finding 3. Pulse numbers are marked `[REAL DATA]` and trace to the seed.
- Invented logo marks: none.
- Em dashes: none.
- **Pillars are dot plus label only: PASS.** The only nodes bound to `pillar/*` variables are the eight 10×10 ellipses inside Pillar tag (`8:164`, `8:167`, `8:170`, `8:173`, `8:176`, `8:179`, `8:182`, `8:185`). No pillar fill on any card, column or screen, and no pillar tint or ink tokens exist.
- **Leaf corner only on the focal KPI tile and the empty state: PASS.** Mixed-radius (28/8/28/8) nodes: `10:126` (KPI focal), `10:223` (Empty state leaf shape), and the three KPI tile instances on Pulse (`12:100`, `12:231`, `12:255`). None on Pipeline or elsewhere.

## Check 6: Pipeline board, filled versus quiet

Frames: filled `13:2` (Light), `13:628` (Dark); quiet `14:1089` (Light), `14:1556` (Dark). Same 40 cards (12 / 9 / 9 / 10).

**Filled (every card in its stage pastel)**
- *Focal point:* none. The Failed card is the single card that needs action. Against its neighbours its fill is 1.01 to 1.04:1 in lightness (hue only); the chip, red text and Retry now button are what mark it. The eye lands on the column headers and the tallest card, not on Failed.
- *Scanability:* strong at column level (one hue per column, text 6.61 to 8.05:1 on every fill) and flat inside a column. Because the column header, the fill and the chip all state the stage, the fill adds no information except for the two off-column cards (Failed, Publishing), which sit in Scheduled. 40 equal-weight blocks read as four colour bands.
- *Dark brightness:* worst case. Dark fills are 10.8 to 11.9:1 against the page, luminance 0.58 to 0.64 against 0.008. The board is the brightest surface in the app and outshines the accent button.

**Quiet (fill only for Failed and Publishing)**
- *Focal point:* clear. The warm pink Failed card tops the Scheduled column and is the only saturated block (Dark: 9.65:1 against the card surface, so it pops). Publishing in light blue sits directly under it; it matches Failed in lightness (0.826 vs 0.835), so hue and the red text still do the separating.
- *Scanability:* better. Titles are the dominant element, the glyph in its mark colour (3.53 to 4.18:1 Light, 8+ Dark) carries the stage, and the chip is gone (stage stated twice, not three times). Costs: the stage word is not on the card (finding 7), card edges are faint (1.12 Light, 1.05 Dark, finding 14), and some of B's garden colour is lost.
- *Dark brightness:* calm. Surface cards on the dark column; only two cards are bright.

**Recommendation: ship Quiet for the Pipeline board.** It is the only version that passes the Block 3 focal-point rule, it keeps pastel doing a job (marking the two cards that are off-column or need action), and it removes the Dark-mode glare. Before shipping, apply findings 2 and 7 (card states, stage word on the card) and consider dropping the Publishing fill in favour of an animated glyph and an outline, so Failed is the only filled card. Keep the filled card for short lists (Pulse "Due next", 3 cards) if the owner accepts the Dark brightness, or move Pulse to quiet too for consistency.

## Pass/fail summary

| # | Check | Result | Notes |
|---|---|---|---|
| 1 | Contrast | PASS with caveats | Zero text or icon failures on any screen in either mode; disabled states 2.10 to 4.13 (finding 5); 2.33 to 2.55 borders on tints, carried by fill (12) |
| 2 | Binding | PASS | 0 unbound fills, strokes, radii, padding, gaps, text styles on the 10 audited surfaces; Dark frames set `semantic=Dark` with 0 hard-coded colours; Foundations pages not scanned |
| 3 | Targets and states | **FAIL** | Calendar cell and Pipeline card have no focus (HIGH); chips 28 px with hover (MEDIUM); buttons, inputs, tabs, nav at 44+ |
| 4 | Spec coverage | PASS with gaps | All components, pages, variables and screens exist; states missing for cell and card; screens not instance-only |
| 5 | Antislop | **FAIL** | Gate fails R-17/R-38 (Pipeline data), R-32/R-39 (focus), Block 3 focal point on the filled board. Pillar dots and leaf corner rules pass; no gradients, glow, em dashes or invented logo |
| 6 | Pipeline board | Quiet recommended | Filled has no focal point and is the brightest thing in Dark; Quiet needs the stage word and card states |

Counts: HIGH 4, MEDIUM 5, LOW 8 (17 findings).
