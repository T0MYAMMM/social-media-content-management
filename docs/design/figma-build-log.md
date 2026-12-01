# Figma build log: Cadence design system, direction B (Seed to Bloom)

- File: https://www.figma.com/design/qvkwKpB0ZhshFQbrYNAp2G (fileKey `qvkwKpB0ZhshFQbrYNAp2G`)
- Built: 2026-12-01 to 2026-12-02, from `docs/design/figma-brief.md`
- Sources: `DESIGN.md`, `docs/design/directions/tokens-b.json`, `b.html`, `contrast-b.csv`, `README.md`, `docs/design/audit.md` §1.3 and §4, `convex/seed.ts`, `components/templates/personal-brand/shared/nav-config.ts`
- Antislop: mode `during` (set by the owner). Delivery Gate at the end of this file.
- Figma MCP calls: **26** (1 create_session, 1 get_libraries, 19 use_figma, 5 get_screenshot). One use_figma call failed (a FILL sizing set before append) and was retried; it is counted. No rate-limit errors.

## Read-me-first

Every component and screen fill, stroke, corner radius, padding and gap is bound to a variable, and every text node uses one of the 12 text styles. The final audit found 0 unbound nodes (details under Phase 7). Light and Dark are modes of the `semantic` collection. Each screen frame sets that mode explicitly, so the Dark frames are clones with only the mode switched.

## Pages and main nodes

| Page | Page id | Main nodes |
|---|---|---|
| Cover | `0:1` | Cover frame `16:110` |
| Foundations / Colour | `2:179` | Colour `4:2` (Light panel `4:6`, Dark panel `4:171`, contrast tables `4:340`, `4:361`) |
| Foundations / Type | `2:180` | Type `5:2` |
| Foundations / Radius & elevation | `2:181` | Radius, elevation, spacing, motion `5:65` |
| Foundations / Motif | `2:182` | Motif doc `3:53`, Stage glyph set `3:33`, Week stem `3:52` |
| Components / Stage | `2:183` | Stage chip `8:159`, Pillar tag `8:187`, Pipeline column header `8:227`, Pipeline card `8:302` |
| Components / Controls | `2:184` | Button `6:53`, Input `6:77`, Tab item `6:97`, Tabs `6:98` |
| Components / Surfaces | `2:185` | Card `10:107`, KPI tile `10:156`, Toast `10:207`, Dialog `10:211`, Empty state `10:222`, Loading state `10:230`, Copilot message `10:243` |
| Components / Navigation | `2:186` | Sidebar nav item `11:29`, Avatar `11:37`, Calendar day cell `11:90`, Sidebar `11:94` |
| Screens / Pulse | `2:187` | Pulse 1440 Light `12:19`, Pulse 1440 Dark `12:220`, Pulse 390 Light `12:243` |
| Screens / Pipeline | `2:188` | Pipeline 1440 Light `13:2`, Pipeline 1440 Dark `13:628`, Alt quiet cards Light `14:1089`, Alt quiet cards Dark `14:1556`, Density verdict note `14:1614` |

## Inventory

- **Variables: 164** in 5 collections.
  - `primitives`: 86. 77 OKLCH-derived hex values from tokens-b.json, 5 shadow colours with alpha, and 4 hover mixes. All hidden (`scopes: []`).
  - `semantic`: 50, with modes Light and Dark. All are aliases to primitives, with WEB code syntax from the b.html CSS names (for example `var(--st-ideation-fill)`).
  - `spacing`: 16. `space/2` to `space/48`, plus `size/target` 44, `size/focus-ring` 2 and `size/hairline` 1.
  - `radius`: 6. sm 12, md 22, lg 28, pill 999, leaf-lg 28, leaf-sm 8.
  - `motion`: 6 durations in ms.
- **Styles: 15.**
  - 12 text styles: `display/lg`, `display/md`, `display/mobile`, `display/wordmark`, `title/lg`, `title/md`, `body/md`, `body/sm`, `label/md`, `label/sm`, `caption/md`, `caption/strong`.
  - 3 effect styles: `elevation/0-flat`, `elevation/1-drag`, `elevation/2-overlay`. Their shadow colours are bound to `semantic/shadow/*`, so dark mode switches to black at 0.35 and 0.65.
- **Component sets: 15.** Stage glyph (6), Stage chip (24), Pillar tag (8), Pipeline column header (4), Pipeline card (10: 6 Filled + 4 Quiet), Button (24), Input (4), Tab item (4), Card (2), KPI tile (2), Toast (3), Copilot message (2), Sidebar nav item (8), Avatar (2), Calendar day cell (5).
- **Standalone components: 6.** Week stem, Tabs, Dialog, Empty state, Loading state, Sidebar.
- **Fonts:** Parkinsans (Bold) and Rubik (Regular, Medium, SemiBold) were both available in Figma. **No fallback used.**

## Phases

1. **Access and discovery.** Figma tools were present. The file was empty (1 page, no variables or styles). No libraries were attached; the community kits on offer (Material 3, Apple OS kits, Simple Design System) don't fit this brand, so I built everything from the tokens. I skipped `search_design_system` because the file had no assets and no library keys to search, and the use_figma inventory had already confirmed that.
2. **Variables and styles** (1 call). All five collections, 12 text styles, 3 effect styles and the 11-page skeleton.
3. **Foundations** (4 calls, including 1 get_screenshot).
   - Motif: glyphs imported from the b.html SVGs.
   - Colour: both mode panels, plus all 139 contrast pairs from contrast-b.csv.
   - Type, and Radius & elevation.
   - Screenshot fixes: the stage cards were clipped on the Colour page, and the spacing bars were in the accent colour (now `line-strong`).
4. **Components** (6 calls).
   - Controls: fixed the clipped set heights, a hover overlay that rendered solid black, the tab indicators, and the focus ring, which needs clipping turned on.
   - Stage: fixed chip and tag widths, which `resize()` had collapsed.
   - Surfaces: one failed call, then retried.
   - Navigation.
5. **Pulse** (2 calls). Light 1440, Dark clone, 390 Light. Fix: the frame height clipped the sidebar.
6. **Pipeline** (6 calls). 40-card board in Light and Dark, both screenshotted, then the quiet-card alternative in Light and Dark, both screenshotted.
7. **Audit, cover and fixes** (4 calls).
   - Binding audit over all 10 content pages (1,425 nodes).
   - Cover page.
   - Fixes: the Stage glyph set radius; the 390 button set to full width; the cover index set to 3 columns; the empty-state padding (it asked for `space/28`, which didn't exist; now added).

## Decisions (one line each)

- **Spacing scale.** tokens-b.json has none, so I took the px steps b.html actually uses (2 to 48, plus 28 for the empty state).
- **Hover colours.** b.html uses `color-mix(in oklab, accent 86%, ink)`. That became two semantic tokens, `accent-hover` and `danger/solid-hover`, computed in OKLab. Label contrast: 7.53 and 8.74 for accent, 6.28 and 7.38 for danger, all passing. Why: a 14% ink overlay paint rendered as solid black in Figma.
- **Title style is Rubik SemiBold 20/28,** per tokens-b.json. The brief's "Parkinsans display/title" conflicts with the token file, and the token file decides.
- **Pillars are dots only.** Pillar tint and ink tokens were not created, per the brief. Pillar tags are not placed on stage-filled cards, because pillar-dot-on-pastel pairs were never verified and the data model doesn't link content to pillars yet.
- **Stage chip.** 6 stages (Publishing included) × Placement (Standalone, On card) × State (Default, Hover). On card, the chip is outlined, as in b.html.
- **Text on stage-filled cards** uses only the stage ink. ink-muted on a pastel has no verified pair, and dark mode never puts stage ink on the dark surface.
- **No icon library.** Stage glyphs are the motif. The alert circle is the only generic glyph, and nav items have no icons (R-04).
- **Today in the calendar** is marked with an ink circle, not the accent: the accent is reserved for actions, focus and selection.
- **Copilot user bubble** is surface-2, not accent, for the same reason.
- **Focus ring** is two bound drop shadows (focus at spread 4, bg at spread 2), which gives a 2 px ring with a 2 px offset.
- **Text properties** are exposed where screens override text: Button Label, Input Label/Value/Help, KPI Label/Value/Note/Show breakdown, Nav Label/Count, Column Count, Avatar Initials, Calendar Date. A variant set shares one default value per property, so some variant previews show the shared default (the KPI focal preview reads "Drafts / 7"); instances override it.
- **Pulse "due-today" list.** The seed has nothing due today (Tue 1 Dec), so the panel is titled "Due next", says so honestly, and shows the three scheduled seed posts.
- **Pipeline board density.** The seed has 14 items (4/3/3/4). The 40-card board reuses seed idea and item titles and says so on the canvas.
- **Admin Panel nav group** is left out of the sample sidebar.

## Pipeline density verdict

**Too loud at 40 cards.** Light reads as four solid colour bands. It stays readable because each column is a single hue, but the one card that needs action (Failed) is only slightly louder than its 39 neighbours, and each stage is stated three times (column header, card fill, outlined chip). In dark mode the 40 pastel blocks are the brightest objects on the screen.

**Proposed adjustment** (alternative frames `14:1089` and `14:1556`; the originals are untouched): `Pipeline card / Tone=Quiet`. Cards become surface cards with the stage glyph in the mark colour, and the pastel fill is kept only for cards that need attention or are in flight (Failed, Publishing). The failed card then becomes the clear focal point and the dark board calms down. The cost is that B loses some of its garden colour on a full board, while at low counts (Pulse shows 3 cards) the filled card still works. This needs an owner decision. The reasoning is also on the canvas in the "Density verdict" note `14:1614`.

## Delivery Gate (antislop), run on the Figma output

### Block 1: Hard Gate

| Item | Result | Evidence |
|---|---|---|
| R-02 em dash | PASS | Audit scanned every text node on 10 pages: 0 em dashes. |
| R-03 mobile | PASS | Pulse 390 frame reviewed by screenshot. Nothing escapes its container; text wraps; the KPI grid wraps to a second row by design. |
| R-17 unsourced numbers | PASS | Pulse numbers (3, 7 = 4 + 3, 9, 15.6K = 12,480 + 3,120) come from convex/seed.ts and are marked [REAL DATA]. The 40-card board is labelled a density test. |
| R-18 testimonials | PASS | None. |
| R-23 assets | PASS | Wordmark set in Parkinsans, no logo mark. The avatar uses initials "CS" from the seed displayName. No photos. |
| R-24 nav | PASS | Sidebar labels and counts come from nav-config.ts (Ideation 3, Studio 3, Calendar 3, Inbox 9 from the seed). No invented routes. |
| R-25 contrast | PASS | All 139 token pairs pass (lowest text pair 5.38, lowest non-text 3.53). Pairs new in Figma were computed: hover labels 6.28 to 8.74; nav active accent-ink on surface-2 5.95 / 8.82; today circle 14.72 / 16.11. Secondary button on dark pastels: border 2.33, but its surface fill gives 9.65:1 (WCAG 1.4.11 is met by the fill). Light: border 3.57. Disabled states are exempt. |
| R-26 controls that do nothing | PASS (design file) | Every button carries an action label ("Schedule post", "Retry now", "Add an idea", "Publish again", "Check status"). Behaviour is specified in the component descriptions. Nothing is clickable in a static Figma file. |
| R-27 empty, loading, error | PASS | Empty state, Loading state (labelled skeletons), Toast Error, and the failed Pipeline card with Retry now, all in the library. |
| R-28 FAQ | PASS | None. |
| R-32 keyboard and focus | PASS (design file) | Focus variants on Button, Tab item and Sidebar nav item (2 px ring, 2 px offset). The dialog starts focus on Cancel. Keyboard behaviour is in the descriptions; to be verified in code. |
| R-33 patching | PASS | Nothing patched. Every node was created by use_figma scripts in this file; no app code touched. |
| R-34 theme breaks | PASS | Pulse and Pipeline were screenshotted in Light and Dark; the Colour page shows both panels. |
| R-35 verify | PASS (design file) | Every phase was screenshotted. A structural binding audit ran over 1,425 nodes. There is no app to click through: the gate applies to the code port later. |
| R-36 fabricated claims | PASS | None. |
| R-37 direction | PASS | DESIGN.md direction B, dials 2/2/2. |
| R-38 fabricated realistic content | PASS | Titles, platforms, dates and pillars come from the seed. The extra board cards are declared on the canvas as reused seed titles. Day-of-week dates follow b.html's "today = Tue 1 Dec". |
| R-39 semantics and affordances | PASS (design file) | Hover, focus and disabled variants exist. Every field has a visible label. Motion descriptions cap Publishing at 2 cycles and switch off under reduced motion. |
| R-40 performance | PASS | No images or media; no performance numbers. |

### Block 2: Purpose-Gate

| Item | Result | Reason written |
|---|---|---|
| R-01 gradients, glow | PASS | None used. |
| R-04 icons | PASS | No icon set. The growth glyphs are the stage motif, and the alert circle is used only for Failed and warnings. |
| R-06 typography | PASS | Brand reasons for Parkinsans and Rubik are on the Type page. No monospace, no wide-tracked caps. |
| R-07 background pattern | PASS | Plain backgrounds. |
| R-08 arrows on buttons | PASS | None. |
| R-09 badges | PASS | Chips mark real stages only; counts are real seed counts. |
| R-10 glass | PASS | None. |
| R-12 shadow | PASS | Only two shadow levels: drag (1) and overlay (2), used by Toast and Dialog only. |
| R-13 glow | PASS | None. |
| R-14 identical cards | PASS | Pulse has one focal KPI tile (wider, leaf corner, week stem) and three quiet ones. |
| R-19 animation | PASS | Three motion jobs only, documented: state change 180 ms, publishing 2 × 900 ms then stop, published moment 300 ms. |
| R-22 illustrations | PASS | Only the motif (glyphs, week stem, empty-state seed). |

### Block 3: Liveliness

| Item | Result | Evidence |
|---|---|---|
| Dials set | YES | ENERGY 2 / RHYTHM 2 / MOTION 2, on the Cover. |
| Output matches dials | YES | Transitions plus one moment; layout consistent with a few breaks. |
| One focal point per screen | YES | Pulse: the Scheduled this week tile. Pipeline: weak in the filled version, which is why the quiet proposal exists. Clear in the proposal (the Failed card). |
| Structural whitespace | YES | 32 px page padding, 24 between sections, 12 inside groups. |
| One deliberate accent | YES | Grape only on primary buttons, focus, the selected tab and the active nav item. |
| Identity motif | YES | Seed to bloom, in three named places. |
| Design Read declared | YES | In DESIGN.md. |

### Block 4: Craftsmanship and Quality Locks

| Item | Result | Note |
|---|---|---|
| C-1 to C-5 | PASS | Decisions listed above. No empty template sections. Both modes and 390 checked. No invented data. |
| R-05 template layout | PASS | Pulse is built around "what goes out next" and Pipeline around "where each post is". |
| R-11 all pill | PASS | Five radii with jobs; pills only on chips, tags, avatars and counts. |
| R-15 generic CTAs | PASS | Action verbs only. |
| R-16 buzzwords | PASS | None. |
| R-20 generic if renamed | PASS | The growth-stage motif is tied to Cadence stage semantics. |
| R-21 dark mode | PASS | Light and Dark are both built; mode switching is a variable mode. |
| R-29 palette size | PASS with written reason | More than 3 hues by owner decision: pastel as coding (5 stage hues plus 8 pillar dots) on a neutral base with one accent. |
| R-30 clone | PASS | Not modelled on any product. |
| R-31 one-line reasons | PASS | See Decisions. |

**Gate result: PASS.** No FAIL items. Open owner decision: whether to adopt the quiet-card proposal for full boards. The gate rows marked "design file" have to be run again on the code port, where controls, keyboard and click-through become testable.

## Not done or out of scope

- No Code Connect mappings: the app components don't exist in the new style yet.
- No separate review frames per component: the component sets show every variant, and the screens show them in use.
- Pipeline card has no Dragging or Ambiguous-failure variant. Dragging is shown on the Radius & elevation page; the ambiguous failure is the Toast "May already be live" plus the Dialog.

## Fix round 1 (2026-12-02)

Input: `docs/design/qa-figma.md` (17 findings) and the owner decision in DESIGN.md, "Pipeline density (owner, 2026-12-02): quiet board". Antislop mode: during. Figma MCP calls this round: **36** (1 create_session, 21 use_figma, of which 9 were read-only, 14 get_screenshot). No errors, no rate limits. No app code edited; nothing committed.

**Owner decision applied: the quiet Pipeline board ships.** `14:1089` is now "Pipeline / 1440 / Light" and `14:1556` is "Pipeline / 1440 / Dark", moved to the top of Screens / Pipeline. The filled boards `13:2` and `13:628` (renamed "... / Filled (explored)") and the density verdict note `14:1614` sit in the section **"Explored, not chosen: filled board"** `31:2047`. Nothing was deleted. Their board data was left as it was, and the verdict note says so. This resolves finding 4 (no focal point) and finding 8 (Dark glare) for the shipped Pipeline screens. Correction to the gate at the top of this log: the filled board failed Block 3 (QA finding 4), so "Gate result: PASS" held for the quiet board only.

### New foundations

| Item | Id | Value |
|---|---|---|
| `control-line` (semantic, stroke) | `VariableID:25:3` | Light: line-strong primitive `#6a8076`. Dark: new primitive `neutral/control-line-dark` `VariableID:25:2` `#5d7169` |
| `disabled/fill` (fill) | `VariableID:25:4` | same primitives as surface-2 |
| `disabled/ink` (text) | `VariableID:25:5` | same primitives as ink-muted |
| `disabled/line` (stroke) | `VariableID:25:6` | same primitives as line |
| `size/focus-ring-outer` (effect spread) | `VariableID:25:7` | 4 |
| Effect style `focus/ring` | `S:7f0856fc9ffbebc74b0be46197493ad581463138` | two drop shadows: `focus` colour, spread `size/focus-ring-outer`; `bg` colour, spread `size/focus-ring` (2). Colours and spreads bound |
| Page header (set) | `30:41` | Size=Desktop `30:35` (display/lg), Size=Mobile `30:38` (display/mobile); text props Title, Subtitle |
| Section header | `30:42` | Title (title/lg), Subtitle (body/sm, ink-muted) |
| Note | `30:45` | caption/md, ink-muted; text prop Note |
| Wordmark | `30:47` | "Cadence", display/wordmark |

### Contrast, computed by script (WCAG 2.2), Light / Dark

| New pair | Light | Dark | Needs |
|---|---|---|---|
| disabled/ink on disabled/fill (button label, input value) | 6.25 | 8.61 | 4.5 |
| Input disabled label, ink on bg | 14.72 | 16.11 | 4.5 |
| Input disabled help, ink-muted on bg | 6.74 | 9.14 | 4.5 |
| Quiet card stage word, ink-muted on surface | 6.98 | 8.17 | 4.5 |
| Quiet card edge, line-strong vs column (surface-2) | 3.79 | 4.36 | 3 |
| Quiet card hover/drag edge, ink-muted vs column | 6.25 | 8.61 | 3 |
| Calendar hover border, line-strong vs bg | 4.08 | 4.63 | 3 |
| Calendar hover date, ink on surface-2 | 13.66 | 15.18 | 4.5 |
| Focus ring vs bg / vs column | 6.41 / 5.95 | 9.36 / 8.82 | 3 |
| control-line vs bg, surface, surface-2, every stage fill and tint | min 3.42 (production fill) | min 3.10 (surface) | 3 |

Script audit of the shipped screens after the fixes (`12:19`, `12:220`, `12:243`, `14:1089`, `14:1556`, each in its own mode): **0** text contrast failures (lowest 5.95 Light, 7.83 Dark), **0** card-edge failures (lowest 3.79 Light, 4.36 Dark), **0** unbound fills, strokes, radii, padding or gaps, **0** text nodes without a text style, **0** text nodes outside an instance.

### Findings: what was done

| # | Finding | Fix | Node ids |
|---|---|---|---|
| 1 | Calendar cell has no Hover or Focus | New variant property `Interaction` = Default, Hover, Focus for all 5 states (15 variants). Hover: surface-2 fill, line-strong border. Focus: line-strong border plus `focus/ring` (clip content on, so the spread renders). Keyboard behaviour in the description | Set `11:90`. Hover: `26:1674`, `26:1680`, `26:1686`, `26:1698`, `26:1716`. Focus: `26:1677`, `26:1683`, `26:1692`, `26:1707`, `26:1728`. Renamed Default: `11:41`, `11:44`, `11:47`, `11:55`, `11:68` |
| 2 | Pipeline card has no Hover, Focus or Dragging | New property `State` = Default, Hover, Focus, Dragging on all 10 Stage x Tone variants (40 variants). Hover: stronger edge plus `elevation/0-flat`. Focus: `focus/ring`. Dragging: `elevation/1-drag` (level 1) plus the stronger edge. Keyboard move written in the description (Tab, Space to lift, arrows, Space to drop, Escape) | Set `8:302`. New variants `27:142` to `27:347` (30). Focus variants: `27:148`, `27:166`, `27:184`, `27:202`, `27:220`, `27:241`, `27:267`, `27:291`, `27:315`, `27:339` |
| 3 | Pipeline data contradicts the seed and Pulse | Scheduled column now leads with the 3 seed items at their seed dates, matching Pulse: Hook formula post Wed 2 Dec, Repurposing loop carousel Thu 3 Dec, Threads vs IG thread Fri 4 Dec. Failed card retitled "Example failed post", date replaced by "Example state", layer `[EXAMPLE STATE] Pipeline card / Failed`. Publishing card retitled "Example post in flight", layer `[EXAMPLE STATE] ...`. The 16 padding cards are layer-named `[SYNTHETIC] Pipeline card`, and one Note per board names them and every invented date (Mon 7 to Thu 10 Dec; 16, 13, 11, 9, 6, 4 Nov). No title now appears in three columns. The Failed main variants carry the same placeholder text | Light: Failed `14:1340`, Publishing `14:1355`, seed cards `14:1367`, `14:1375`, `14:1383`, synthetic `14:1391` to `14:1415`, retitled Published `14:1520`, note `31:2038`. Dark: `14:1593` to `14:1601`, `14:1611`, note `31:2045`. Main text: `8:295`, `8:296`, `27:235`, `27:236`, `27:244`, `27:245`, `27:253`, `27:254` |
| 4 | Filled board has no focal point | Resolved by the owner decision: quiet board ships; filled boards moved, not deleted | Section `31:2047`; `13:2`, `13:628`, `14:1614` |
| 5 | Disabled text under 4.5:1 | Removed the 0.45 and 0.60 opacity. Disabled = `disabled/fill`, 1 px `disabled/line` border (weight bound to `size/hairline`), `disabled/ink` label. Input disabled keeps an ink label and readable help text. Descriptions and doc text updated | Buttons `6:11`, `6:19`, `6:27`, `6:35`, `6:43`, `6:51`; Input `6:72` (`6:73` to `6:76`); doc text `6:4`, `6:56` |
| 6 | Stage chip and Pillar tag: 28 px with Hover | **Decision: both are labels, not controls.** Not focusable, no hover, so 28 px is fine. Deleted the 12 `State=Hover` chip variants after checking they had 0 instances; the chip set is now Stage x Placement (12). If a stage filter ships later, it is a separate control with a 44 px hit area | Chip set `8:159`; removed `8:15`, `8:23`, `8:33`, `8:45`, `8:56`, `8:66`, `8:78`, `8:92`, `8:108`, `8:126`, `8:141`, `8:153`; Pillar tag `8:187` (description); doc `8:10` |
| 7 | Quiet card drops the stage word | Quiet variants now show glyph plus the stage word (caption/strong, ink-muted) in a "Stage label" row; date right-aligned | `14:1053`, `14:1060`, `14:1069`, `14:1077`; wrappers `27:134`, `27:136`, `27:138`, `27:140`; text `27:135`, `27:137`, `27:139`, `27:141` |
| 8 | Dark filled cards glare | Resolved for Pipeline by the owner decision. Pulse "Due next" keeps 3 filled cards, as DESIGN.md allows for small sets (under about 6 cards) | n/a |
| 9 | Screens not built only from instances | Added Page header, Section header, Note, Wordmark and swapped them in. All text on the 5 shipped frames is now inside instances. Layout containers (Main, header row, Due next panel, board columns) stay frames, all bound to variables: a Figma instance cannot hold arbitrary children such as a list of cards | Pulse Light `32:2409`, `32:2412`, `32:2415`; Pulse Dark `32:2417`, `32:2420`, `32:2423`; Pulse 390 `32:2425`, `32:2428`, `32:2431`; Pipeline Light `31:2033`, `31:2036`, `31:2038`; Pipeline Dark `31:2040`, `31:2043`, `31:2045` |
| 10 | Focus rings are raw effects | `focus/ring` effect style with bound colours and spreads, applied to every focus variant: Button, Tab item, Sidebar nav item, Calendar cell, Pipeline card. Input focus is a 2 px focus-colour border, unchanged | Button `6:9`, `6:17`, `6:25`, `6:33`, `6:41`, `6:49`; Tab `6:93`; Nav `11:23`, `11:25`; plus the new focus variants above |
| 11 | ink-muted on stage fills fails in Dark | Rule written into the Card and Pipeline card descriptions: text on a stage fill uses `stage/*/ink` only | `10:107`, `8:302` |
| 12 | Secondary border on Dark tints under 3:1 | Secondary strokes bound to `control-line`: 3.10 or better on every Dark surface and tint, 3.42 or better in Light. Toast actions are Secondary instances and inherit it | `6:21`, `6:23`, `6:25`, `6:29`, `6:31`, `6:33` |
| 13 | Component pages have no mode host | Each Components page now has a "Mode host" frame bound to `bg`, explicit mode Light; switch that frame to Dark to review the Dark variants on their real background | Stage `27:355`, Controls `26:14`, Surfaces `30:49`, Navigation `26:1740` |
| 14 | Quiet card edges faint | All quiet cards are draggable, so every quiet state has an edge of at least 3:1: Default line-strong (3.79 / 4.36), Hover and Dragging ink-muted (6.25 / 8.61), Focus line-strong plus the ring | Quiet variants of `8:302` |
| 15 | Avatar 32 px | The account row is interactive: it is the account menu trigger in `components/templates/_shared/ui/nav-user.tsx`. The whole row is the target, 52 px tall, min height bound to `size/target` (44). The avatar is not a separate target. Written in the Sidebar description | Row `11:136`, Sidebar `11:94` |
| 16 | Pulse focal tile number not larger | **Skipped.** QA says the tile already passes Block 3, and this was not on the owner's list. A larger focal number changes the KPI tile's type scale, which is a design decision, not a fix | n/a |
| 17 | Scope not covered | **Skipped as a finding to fix:** it records what the QA run did not scan. This round re-scanned the 5 shipped frames (above). Foundations pages and stroke-weight bindings were still not scanned | n/a |

Smaller changes made along the way: the Pipeline subtitle now names the keyboard path ("Drag a card, or focus it and press Space, to move it"); the Stage page doc text for chip and card was rewritten to match; the card and chip sets were re-ordered for their wrap layouts.

Known limits, not fixed: Tone=Filled cards (Failed, Publishing) have no edge in Default; their fill and stage-ink text identify them, and Hover, Focus and Dragging add a stage-ink edge. The Account row has no Focus variant yet (out of scope here; flag for the code port).

### Delivery Gate, re-run on the shipped screens

Scope: Pulse 1440 Light `12:19` and Dark `12:220`, Pulse 390 `12:243`, Pipeline 1440 Light `14:1089` and Dark `14:1556`, and the components they use.

| Block | Item | Result | Evidence |
|---|---|---|---|
| 1 | R-02 em dash | PASS | New text written this round has none; the existing text was already at 0 |
| 1 | R-03 mobile | PASS | Pulse 390 viewed after the swap: nothing escapes, header and Due next text wrap |
| 1 | R-17 numbers | PASS | Pulse numbers trace to the seed. Pipeline: 3 scheduled and 4 published dates are seed offsets (today Tue 1 Dec); every other date is named as invented in the on-board `[SYNTHETIC]` note |
| 1 | R-18 testimonials | PASS | none |
| 1 | R-23 assets | PASS | Wordmark is type only, initials avatar, no photos |
| 1 | R-24 nav | PASS | Sidebar unchanged from nav-config.ts |
| 1 | R-25 contrast | PASS | Script: 0 text failures, lowest 5.95 Light / 7.83 Dark; disabled labels 6.25 / 8.61 |
| 1 | R-26 dead controls | PASS (design file) | Every button names its action |
| 1 | R-27 states | PASS | Empty, Loading, Toast error, Failed card with Retry now |
| 1 | R-28 FAQ | PASS | none |
| 1 | R-32 keyboard and focus | PASS (design file) | Focus variants on Button, Tab, Nav item, Calendar cell, Pipeline card, all on `focus/ring`; keyboard move and calendar navigation written in the descriptions; to be verified in code |
| 1 | R-33 patching | PASS | design file only |
| 1 | R-34 theme breaks | PASS | Pipeline Light and Dark, Pulse Light, Dark and 390 viewed after the fixes |
| 1 | R-35 verify | PASS (design file) | Screenshots after each group; structural audit of the 5 frames |
| 1 | R-36 claims | PASS | none |
| 1 | R-37 direction | PASS | direction B, dials 2/2/2 |
| 1 | R-38 fabricated content | PASS | Example states have placeholder titles and `[EXAMPLE STATE]` layers; padding cards are `[SYNTHETIC]` layers and named in the board note; nothing contradicts Pulse |
| 1 | R-39 semantics and affordances | PASS (design file) | Hover, Focus and Disabled exist on every control; chips and tags are labels with no hover; every field has a visible label |
| 1 | R-40 performance | PASS | no media |
| 2 | R-01, R-04, R-06 to R-10, R-13, R-14, R-19, R-22 | PASS | unchanged from the first gate; the chip no longer repeats the column header on ordinary cards (R-09) |
| 2 | R-12 shadow | PASS | `elevation/0-flat` on card hover and `elevation/1-drag` on Dragging: each marks a lifted card |
| 3 | One focal point per screen | YES | Pulse: the Scheduled this week tile. Pipeline: the Failed card is the only saturated block |
| 3 | Dials, whitespace, one accent, motif, Design Read | YES | unchanged |
| 4 | C-1 to C-5, R-05, R-11, R-15, R-16, R-20, R-21, R-29, R-30, R-31 | PASS | decisions written above, one line each |

**Gate result: PASS** for the shipped screens. Open items: finding 16 (LOW, skipped with reason above). Rows marked "design file" must be run again on the code port.

### Screenshots

- `docs/design/figma-shots/pipeline-1440-light.png` (`14:1089`)
- `docs/design/figma-shots/pipeline-1440-dark.png` (`14:1556`)
- `docs/design/figma-shots/pulse-1440-light.png` (`12:19`)
