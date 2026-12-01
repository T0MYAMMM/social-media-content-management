# Cadence revamp: three visual directions

Draft for the owner's pick (2026-12-01). All three follow `DESIGN.md`: a bright base, one saturated accent, pastel only as coding (one hue per pipeline stage, pillars as dot plus label), light and dark, WCAG 2.2 AA everywhere, and the "Cadence" wordmark set in the display face with no new logo mark. The Figma design system gets built from whichever direction the owner picks.

| | **A. Daybeat** | **B. Seed to Bloom** | **C. Rise** |
|---|---|---|---|
| Page | [a.html](a.html) | [b.html](b.html) | [c.html](c.html) |
| Tokens | [tokens-a.json](tokens-a.json) | [tokens-b.json](tokens-b.json) | [tokens-c.json](tokens-c.json) |
| In one line | Sunny white studio, hibiscus accent, a beat line that shows how far a post has travelled | Garden-morning palette, grape accent, stages drawn as seed, sprout, bud, bloom | Sky-white and calm, cobalt accent, a rising four-bar meter that counts stages |
| Accent | Hibiscus pink `#d11c6c` light / `#fd79a3` dark | Grape `#773ac1` / `#be9df7` | Cobalt `#2c5fdd` / `#73a3fc` |
| Base | Warm sunny white, plum ink | Mint-tinted white, forest ink | Cool sky white, navy ink |
| How stage pastel is used | **Lane wash.** Each Pipeline column is filled with its stage colour; cards stay plain | **Card fill.** Each card is filled with its stage colour; columns stay neutral; dark mode keeps the pastels | **Chip and tab.** Pastel only on chips and on each column's header tab |
| Stage hues | yellow, peach, sky, mint | butter, apricot, sky, green | lemon, peach, aqua, mint |
| Non-colour stage signal | Dot position on a wave (start, 1/3, 2/3, end) | Shape (seed, sprout, bud, bloom) | Number of filled bars (1 to 4) |
| Display / UI type | Bricolage Grotesque / Figtree | Parkinsans / Rubik | Unbounded / Lexend |
| Shape | Medium radii: chips 6, controls 10, cards 16, lanes 24, hero 32 | Soft: controls 12, cards 22, panels 28, pill chips, one leaf corner (28/8) | Crisp: chips 6, controls 8, cards 12, panels 20, hero 28 |
| Elevation | Flat, 1 px lines; shadow only when dragged or overlaid | No borders: the fill is the edge; dragged card tilts 2 deg | 1 px lines; dragged card gets the shadow plus a cobalt outline |
| Motif places | Pulse week line, stage glyphs, empty-state wave panel | Stage glyphs, Pulse buds on a stem, empty-state seed | Stage chips, Pulse day bars, empty-state outline bars |
| Published moment | Wave draws to its end (300 ms) | Bud opens into a bloom (300 ms) | Bars fill bottom-up (4 x 160 ms, 40 ms stagger) |
| How loud | Medium: colour comes from whole columns | Loudest: every card is coloured | Quietest: colour in small doses |
| Main risk | Pink accent near the red danger; kept apart by hue (2 vs 27), icon and label | A full board of pastel cards gets busy; growth shapes can drift towards childish if they spread beyond stage glyphs | May feel "not fun" again, since the owner's complaint is exactly that the current theme is too calm |
| Contrast (lowest text / non-text pair) | 5.13 / 3.69 | 5.38 / 3.53 | 5.38 / 3.60 |

Screenshots: `a-1440-light.png`, `a-1440-dark.png`, `a-390-light.png`, and the same for `b` and `c`.

## Recommendation: A, Daybeat

1. **The motif comes from the product.** Cadence means rhythm, and the beat line draws it. The same wave shows the week on Pulse and a post's progress in each stage glyph. B's garden metaphor is lovely but belongs to growth in general, not to Cadence in particular. C's meter is clear, but it reads more like a utility than like the brand.
2. **The colour holds up when the board is full.** Lane wash puts the pastel at column scale, so a 40-card board stays one colour per column while every card stays a white, readable surface for titles, thumbnails and error text. B's filled cards look best with three cards and get busy with forty, and every future card element (thumbnails, avatars, warnings) has to work on five different fills in two modes.
3. **It answers "not fun" without going childish.** Hibiscus plus sunny pastels and Bricolage's slightly wonky shapes are the clearest step away from cream, terracotta and Fraunces, while the UI face (Figtree) and the modest control radii keep it a working tool. C is safest, but it risks the same "too calm" verdict.
4. **Dark mode is the most natural.** Deep tinted lanes with light stage ink read well at night. B's pastel "lanterns" keep colour memory across modes, but they are the brightest objects on a dark screen.

**Worth borrowing if A is picked:** C's habit of putting the motif inside the chip (A already does this with the wave glyph), and B's per-stage drag tilt as a small "picked up" cue. If the owner wants the most colourful option, B is the one; the next step would then be testing a 40-card board before committing.

## How the numbers were made

- `tools/palettes.mjs` holds every colour in OKLCH. `tools/build.mjs` converts it to sRGB hex (reducing chroma if a value is out of gamut), computes the WCAG 2.2 contrast ratio for every pair the components use (`tools/pairs.mjs`), and **refuses to write any file if one pair is below its minimum** (4.5:1 text, 3:1 icons, borders, dots, focus rings). It also fails on an em dash in page text.
- Full tables: the Contrast section of each page and `contrast-a.csv`, `contrast-b.csv`, `contrast-c.csv` (144, 139 and 144 pairs; B has 5 fewer because in B dark the stage ink never sits on the dark surface, only on its own pastel fill).
- Type sizes and motion use the UI/UX KB `kb_scale` and `kb_defaults` (motion-short 150 to 200 ms, medium 250 to 300 ms, ease-standard / ease-enter / ease-exit, 44 px touch target, 2 px focus ring with 2 px offset).
- Rebuild: `node docs/design/directions/tools/build.mjs`. Screenshots and click-through need Playwright: `NODE_PATH=<folder with playwright>/node_modules node tools/shoot.mjs` and `node tools/click.mjs` (set `CHROMIUM_PATH` to reuse an installed headless Chromium).

### Notes for the Figma agent

- Tokens follow the W3C design-token format: `color.light.*` and `color.dark.*` share the same keys (use them as two modes of one collection). Each colour's `$description` carries its OKLCH source. Dimensions are strings like `"16px"`.
- Each stage has `fill` (pastel), `ink` (text and glyph on the fill, and on cards except in B dark) and `mark` (icons, dots and motif strokes on surfaces). `publishing` aliases `scheduled`.
- Pillars have 8 slots (`mark`, `tint`, `ink`). Use dot plus label only. Some pillar hues sit near stage hues (olive near ideation yellow, teal near C's aqua, leaf near B's green); the dot-only form is what keeps them apart, so never use a pillar tint as a card or column fill.
- `$extensions` holds the motif, stage-colour rule and dials for each direction.
- Fonts: all six faces are on Google Fonts under the SIL Open Font License.

## Delivery Gate (antislop), run on all three pages

Mode "during" (owner's choice). Design Read and dials (ENERGY 2 / RHYTHM 2 / MOTION 2, from `DESIGN.md`) are declared at the top of each page. These are static specimen pages, so R-35 was done by running them in headless Chromium (`tools/click.mjs`): 33 checks per page, 99 in total, all pass.

### Block 1: Hard Gate (every answer must be "no")

| Item | A | B | C | Evidence |
|---|---|---|---|---|
| R-02 em dash in text | Pass | Pass | Pass | Build fails on U+2014 in page text; README and tokens grep-checked |
| R-03 mobile overflow or broken layout | Pass | Pass | Pass | `shoot.mjs` measures `scrollWidth - clientWidth` = 0 at 390 and 1440; 390 px screenshots reviewed; contrast table scrolls inside its own box |
| R-17 numbers without a source | Pass | Pass | Pass | KPIs (7 drafts, 3 scheduled, 9 unread, 15.6K = 12,480 + 3,120) and column counts (4/3/3/4) computed from `convex/seed.ts`, each marked `[REAL DATA]` |
| R-18 fictional testimonials | Pass | Pass | Pass | None |
| R-23 assets without instruction | Pass | Pass | Pass | Wordmark set in type, no logo mark, no avatars or photos of people |
| R-24 dead nav links | Pass | Pass | Pass | All 6 nav anchors and footer links resolve (click-through) |
| R-25 contrast below AA | Pass | Pass | Pass | Computed, not estimated; build refuses to write on any failing pair. Disabled button is exempt (WCAG 1.4.3) and also says why it is disabled |
| R-26 controls that do nothing | Pass | Pass | Pass | Theme toggle, Retry/Reset, Schedule post, Save as draft, Save title (validates), Add an idea (focuses the field), Try again, Show all pairs: each verified |
| R-27 missing empty / loading / error | Pass | Pass | Pass | Empty state with cause and action, loading state with label, error banner with retry, field error, failed card with retry |
| R-28 generic FAQ | Pass | Pass | Pass | No FAQ |
| R-32 keyboard | Pass | Pass | Pass | Tab lands on the first link with a 2 px solid focus ring; Retry runs from Enter; native buttons, links, details |
| R-33 patching via scripts | Pass | Pass | Pass | Pages are generated whole by `build.mjs` from source; nothing rewrites app files |
| R-34 a theme breaks | Pass | Pass | Pass | Light and dark both screenshotted and checked; both palettes pass the full pair list |
| R-35 not run or no click-through | Pass | Pass | Pass | `tools/click.mjs`, 33 PASS per page, no console errors, also run with reduced motion |
| R-36 fabricated claims | Pass | Pass | Pass | None |
| R-37 no direction | Pass | Pass | Pass | Built from `DESIGN.md`; pastel kept as coding per the recorded owner decision |
| R-38 fabricated realistic content | Pass | Pass | Pass | Titles, platforms, formats and pillar names from the seed; the page says that the three card stages were varied for the specimen |
| R-39 semantics and affordances | Pass | Pass | Pass | `lang`, unique `<title>`, header/nav/main/footer, one h1, no skipped levels; cursor:pointer on every enabled control (checked); visible labels; icon SVGs `aria-hidden`, week art has an `aria-label`; hover, active and disabled states; publishing motion runs 2 cycles (1.8 s) then stops; all motion off under reduced motion (checked) |
| R-40 performance mechanisms | Pass | Pass | Pass | No images or video; no third-party script (only the Google Fonts stylesheet); no performance numbers reported |

### Block 2: Purpose-Gate (technique allowed with a written reason)

| Item | Result (all three) | Reason written |
|---|---|---|
| R-01 gradients, glow | Pass | None used |
| R-04 icons | Pass | No icon library: every stage glyph is the direction's motif drawn for that stage; the only generic glyph is the "!" circle for Failed |
| R-06 typography | Pass | Each face has a one-line brand reason on its page and in the tokens; no monospace or wide-tracked caps |
| R-07 background pattern | Pass | The old body dot grid is gone; plain backgrounds |
| R-08 arrows on buttons | Pass | None |
| R-09 badges | Pass | Chips only mark real stages; `[REAL DATA]` is a placeholder marker, not a badge |
| R-10 glass | Pass | None |
| R-12 shadow | Pass | Two shadows only: dragged card (level 1) and overlays (level 2) |
| R-13 glow | Pass | None |
| R-14 identical cards | Pass | KPI row has one focal tile (2 columns, motif) and three quiet ones; reason: Pulse answers "what goes out next" |
| R-19 animation | Pass | Three purposes only: state change (180 ms), in-flight publishing (2 cycles, stops), the one published moment (300 ms) |
| R-22 illustrations | Pass | Only the motif (wave, seed, bars), tied to stage meaning |

### Block 3: Liveliness (every answer must be "yes")

| Item | A | B | C |
|---|---|---|---|
| Dials declared | Yes: 2/2/2 | Yes: 2/2/2 | Yes: 2/2/2 |
| Output matches dials | Yes: transitions plus one moment | Yes | Yes |
| One focal point per screen | Scheduled this week tile | Same tile, leaf corner | Same tile |
| Structural whitespace | Yes | Yes | Yes |
| One deliberate accent | Hibiscus only on primary action, focus, selection | Grape, same rule | Cobalt, same rule plus drag outline |
| Identity motif | Beat line | Seed to bloom | Rising meter |
| Design Read declared | Yes | Yes | Yes |

### Block 4: Craftsmanship and Quality Locks (every answer must be "no")

| Item | Result (all three) | Note |
|---|---|---|
| C-1 to C-5 | Pass | Decisions listed with reasons on each page; every control works; sections exist because the brief asks for them; works in both themes, at 390 and 1440, by keyboard and with reduced motion; no invented data |
| R-05 template layout | Pass | App samples are built around the screen's question (Pulse: what goes out next; Pipeline: where each post is), not a default stat row plus chart plus table |
| R-11 all pill | Pass | Each direction has 5 radii with a job each; only B's chips are pills |
| R-15 generic CTAs | Pass | "Schedule post", "Save as draft", "Add an idea", "Retry now", "Try again" |
| R-16 buzzwords | Pass | None |
| R-20 generic if renamed | Pass | Each motif is tied to stage meaning and appears in 3 named places |
| R-21 dark mode | Pass | Working toggle, follows the system setting by default |
| R-29 palette size | Pass with a written reason | More than 3 hues by design: `DESIGN.md` records the owner's decision that pastel is a coding system (5 stage hues plus 8 pillar dots), on top of a neutral base and one accent |
| R-30 clone | Pass | Not modelled on any named product |
| R-31 one-line reasons | Pass | On each page (rationale, facts panel, type, radius jobs, elevation rules, motion jobs) |

UI skill checklist: pass on all items (palette from `DESIGN.md`, accent at the key moment only, no emoji, no bento or stripe defaults, every dot marks a real state, empty/loading/error states name the cause and next action).

### What changed to pass

- **B dark contrast:** the first check failed 6 pairs because B keeps pastel fills in dark mode, so the deep stage ink failed on the dark surface. Fix: B never puts stage ink on the dark surface (chips sit on their fill or are outlined on the card), and a separate `danger.text` token was added for error text on surfaces in every direction.
- **Surface-2 pairs:** added icon, motif and outline-art pairs on the column colour after drawing the empty states and the board strip, so every pair that appears is checked.
- **Invented content removed:** an early warning sample ("Instagram token expires in 3 days") described a feature the app does not have; replaced with the app's real "May already be live" state.
- **Copy honesty:** "cards stay white" was wrong in dark mode; changed to "plain surface".
- **Colour coding:** the leaf on B's Pulse buds first used the published green; changed to the scheduled colour so the tile uses one stage only.
- **Composition:** the Pipeline sample had a large empty area beside the column; added a board-at-a-glance strip with real seed column counts, which also shows each direction's stage-colour rule on all four stages.
- **Legibility:** C's meter glyph raised from 16 to 18 px so 1, 2 and 3 filled bars are easier to tell apart.
- **Reduced motion:** confirmed the Retry flow completes instantly and no animations run.

Open questions for the owner, not blocking: the A accent and danger are both warm reds at a distance (kept apart by hue, icon and label); and if B is chosen, try a full 40-card board before locking it.
