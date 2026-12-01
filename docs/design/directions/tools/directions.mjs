// Content and non-colour decisions for each direction. Colour lives in palettes.mjs.
// Text here is shown on the pages: no em dashes (antislop R-02), no buzzwords (R-16).

export const DIRECTIONS = {
  a: {
    id: "a",
    letter: "A",
    name: "Daybeat",
    oneLine: "A sunny white studio with one hibiscus-pink accent and a soft beat line that marks how far a post has travelled.",
    rationale:
      "Cadence is about keeping a rhythm, so this direction draws the rhythm. A soft wave with beat dots runs through the week on Pulse and through each stage glyph, and the dot moves along the wave as a post moves from idea to published. Pastel lives in the Pipeline lanes: each column is washed in its stage colour, and the white cards sit on top, so you read the stage before you read a title. Bricolage Grotesque gives page titles and big numbers a hand-cut, slightly wonky warmth; Figtree keeps the working text plain and open. Hibiscus pink is the only loud colour, and it only appears where you act.",
    designRead:
      "Reading this as: a content-planning workspace for Instagram and Threads creators, in a sunny, rhythmic studio language with lane-washed stage colour, dial ENERGY 2 / RHYTHM 2 / MOTION 2.",
    dials: { energy: 2, rhythm: 2, motion: 2 },
    accentName: "Hibiscus",
    stageApplication: "Lane wash: each Pipeline column is filled with its stage pastel; cards sit on the plain surface with a 1 px line; chips repeat the pastel.",
    fonts: {
      display: { family: "Bricolage Grotesque", query: "Bricolage+Grotesque:opsz,wght@12..96,500..800", fallback: "ui-sans-serif, system-ui, sans-serif", reason: "Ink-trap quirks and an optical-size axis give titles and numbers a hand-made, upbeat voice without turning childish." },
      ui: { family: "Figtree", query: "Figtree:wght@400..700", fallback: "ui-sans-serif, system-ui, sans-serif", reason: "Open, friendly geometric shapes that stay clear at 12 to 14 px on dense cards." },
    },
    type: {
      display: { font: "display", size: 48, line: 52, weight: 700, tracking: -0.02, mobileSize: 36, mobileLine: 40, use: "Page title, KPI numbers (1 to 2 per screen)" },
      title: { font: "ui", size: 20, line: 28, weight: 650, tracking: -0.01, use: "Section and column titles, card titles at 16" },
      body: { font: "ui", size: 16, line: 24, weight: 400, tracking: 0, use: "Body, inputs, buttons" },
      caption: { font: "ui", size: 12, line: 16, weight: 550, tracking: 0.01, use: "Meta, chip labels, helper text" },
    },
    radius: [
      { key: "xs", v: 6, job: "Stage chips, pillar tags, focus ring corners" },
      { key: "sm", v: 10, job: "Inputs and buttons: modest, reads as a control" },
      { key: "md", v: 16, job: "Cards and KPI tiles" },
      { key: "lg", v: 24, job: "Pipeline lanes and panels" },
      { key: "hero", v: 32, job: "Empty state panel with the wave top edge (motif host)" },
    ],
    elevation: [
      "Level 0: page and cards sit flat; cards are separated by a 1 px line, never a shadow.",
      "Level 1: a dragged card lifts with the drag shadow so it reads as held in the hand.",
      "Level 2: popovers, menus and dialogs use the overlay shadow; nothing else floats.",
    ],
    shadows: {
      drag: "0 2px 4px rgb(60 20 45 / 0.08), 0 14px 28px -10px rgb(60 20 45 / 0.22)",
      overlay: "0 4px 8px rgb(60 20 45 / 0.08), 0 24px 48px -16px rgb(60 20 45 / 0.28)",
    },
    motif: {
      name: "Beat line",
      what: "A soft wave with beat dots. On Pulse, each scheduled post is a beat on the week line. In a stage glyph, the dot's position on the wave says which stage the post is in (start, one third, two thirds, end), so stage is never shown by colour alone.",
      places: [
        "Pulse: the week line in the Scheduled this week tile (a beat on each day with a post).",
        "Stage glyphs in chips and lane headers (dot position on the wave = stage).",
        "Empty state: a flat line that starts to wave, inside a panel with a wave top edge.",
      ],
      moment: "Published moment: the wave draws to its end and the dot lands there (300 ms, ease-enter). Publishing: the dot travels the wave twice (2 x 900 ms) and stops.",
    },
  },
  b: {
    id: "b",
    letter: "B",
    name: "Seed to Bloom",
    oneLine: "A fresh garden-morning palette with a grape accent, where every stage is a growing shape and cards are filled with their stage colour.",
    rationale:
      "This direction leans on growth instead of rhythm: an idea is a seed, production is a sprout, scheduled is a bud and published is a bloom. Those four shapes do double duty as the non-colour stage signal and as the brand's one bit of illustration. Pastel is at its strongest here: each Pipeline card is filled with its stage colour, so a board reads like a planted bed, and the columns stay neutral. Parkinsans has round, open shapes with a little bounce for titles and numbers; Rubik's softened corners carry that softness into the UI. Corners are generous (squircle-like) but inputs and buttons stay at 12 px so controls still look like controls. Grape violet is the action colour because no stage uses it.",
    designRead:
      "Reading this as: a content-planning workspace for Instagram and Threads creators, in a soft, organic garden language with stage-filled cards, dial ENERGY 2 / RHYTHM 2 / MOTION 2.",
    dials: { energy: 2, rhythm: 2, motion: 2 },
    accentName: "Grape",
    stageApplication: "Card fill: each Pipeline card is filled with its stage pastel and uses the stage's deep ink for all text; columns stay neutral. Dark mode keeps the pastel fills.",
    fonts: {
      display: { family: "Parkinsans", query: "Parkinsans:wght@400..800", fallback: "ui-rounded, system-ui, sans-serif", reason: "Round, open letterforms with a gentle bounce: cheerful for titles and numbers, still adult." },
      ui: { family: "Rubik", query: "Rubik:wght@400..700", fallback: "ui-sans-serif, system-ui, sans-serif", reason: "Slightly rounded corners echo the squircle shapes; sturdy numerals and good weight range for UI." },
    },
    type: {
      display: { font: "display", size: 44, line: 50, weight: 700, tracking: -0.01, mobileSize: 34, mobileLine: 40, use: "Page title, KPI numbers (1 to 2 per screen)" },
      title: { font: "ui", size: 20, line: 28, weight: 600, tracking: 0, use: "Section and column titles, card titles at 16" },
      body: { font: "ui", size: 16, line: 24, weight: 400, tracking: 0, use: "Body, inputs, buttons" },
      caption: { font: "ui", size: 12, line: 16, weight: 500, tracking: 0.01, use: "Meta, chip labels, helper text" },
    },
    radius: [
      { key: "sm", v: 12, job: "Inputs and buttons" },
      { key: "md", v: 22, job: "Cards and KPI tiles: soft, garden-like" },
      { key: "lg", v: 28, job: "Columns and panels" },
      { key: "pill", v: 999, job: "Stage chips and pillar tags only (small, so the pill reads as a label)" },
      { key: "leaf", v: "28px 8px", job: "Leaf corner (28/8 alternating) on the focal KPI tile and the empty-state shape only" },
    ],
    elevation: [
      "Level 0: cards have no border and no shadow; their stage fill is the edge.",
      "Level 1: a dragged card gets the drag shadow and a 2 deg tilt, like a seed packet picked up.",
      "Level 2: popovers, menus and dialogs use the overlay shadow; nothing else floats.",
    ],
    shadows: {
      drag: "0 2px 4px rgb(20 50 40 / 0.08), 0 16px 30px -12px rgb(20 50 40 / 0.24)",
      overlay: "0 4px 8px rgb(20 50 40 / 0.08), 0 24px 48px -16px rgb(20 50 40 / 0.28)",
    },
    motif: {
      name: "Seed to bloom",
      what: "Four growth shapes: seed (ideation), sprout (production), bud (scheduled, opening while publishing), bloom (published). The shape is the stage, so colour is never the only signal.",
      places: [
        "Stage chips and column headers (the shape for that stage).",
        "Pulse: the Scheduled this week tile shows one bud per scheduled post on a stem across the week.",
        "Empty state: a single seed inside a large leaf-cornered shape.",
      ],
      moment: "Published moment: the bud opens into a bloom (petals scale in, 300 ms, ease-enter). Publishing: the bud breathes open and closed twice (2 x 900 ms) and stops.",
    },
  },
  c: {
    id: "c",
    letter: "C",
    name: "Rise",
    oneLine: "A clear sky-white workspace with a cobalt accent and a rising four-bar meter that counts stages like a level gauge.",
    rationale:
      "This direction keeps most of the screen calm and lets the rise motif carry the optimism: four bars that step up from left to right, filled one per stage. The meter is a level gauge for a post (one bar for an idea, four for published) and, on Pulse, the same bars rise on the days that have something going out. Pastel is the most restrained of the three: it lives in stage chips and in a coloured header tab on each Pipeline column, while cards stay plain. Unbounded is wide, round and confident for titles and big numbers; Lexend shares its width and was drawn for easy reading at small sizes. Cobalt is the action colour: crisp next to the warm pastels, and the scheduled stage moves to aqua so the two never meet.",
    designRead:
      "Reading this as: a content-planning workspace for Instagram and Threads creators, in a clear, upbeat sky language with chip-and-tab stage colour, dial ENERGY 2 / RHYTHM 2 / MOTION 2.",
    dials: { energy: 2, rhythm: 2, motion: 2 },
    accentName: "Cobalt",
    stageApplication: "Chip and tab: stage pastel only on chips and on each column's header tab; cards and columns stay neutral.",
    fonts: {
      display: { family: "Unbounded", query: "Unbounded:wght@500..800", fallback: "ui-sans-serif, system-ui, sans-serif", reason: "Wide, round and bold: reads as bright and forward-looking at title and number sizes." },
      ui: { family: "Lexend", query: "Lexend:wght@400..700", fallback: "ui-sans-serif, system-ui, sans-serif", reason: "Drawn for reading ease with generous spacing; its width matches Unbounded so the pair feels like one family." },
    },
    type: {
      display: { font: "display", size: 40, line: 46, weight: 650, tracking: -0.02, mobileSize: 30, mobileLine: 36, use: "Page title, KPI numbers (1 to 2 per screen)" },
      title: { font: "ui", size: 20, line: 28, weight: 600, tracking: -0.005, use: "Section and column titles, card titles at 16" },
      body: { font: "ui", size: 16, line: 24, weight: 400, tracking: 0, use: "Body, inputs, buttons" },
      caption: { font: "ui", size: 12, line: 16, weight: 500, tracking: 0.01, use: "Meta, chip labels, helper text" },
    },
    radius: [
      { key: "xs", v: 6, job: "Stage chips, pillar tags, meter bars (2 px on bars)" },
      { key: "sm", v: 8, job: "Inputs and buttons" },
      { key: "md", v: 12, job: "Cards and KPI tiles" },
      { key: "lg", v: 20, job: "Columns and panels; header tabs use 20 on top corners only" },
      { key: "hero", v: 28, job: "Empty state panel (motif host)" },
    ],
    elevation: [
      "Level 0: cards are white on a tinted column with a 1 px line.",
      "Level 1: a dragged card gets the drag shadow and a cobalt 2 px outline (selection colour).",
      "Level 2: popovers, menus and dialogs use the overlay shadow; nothing else floats.",
    ],
    shadows: {
      drag: "0 2px 4px rgb(20 30 70 / 0.08), 0 14px 28px -10px rgb(20 30 70 / 0.22)",
      overlay: "0 4px 8px rgb(20 30 70 / 0.08), 0 24px 48px -16px rgb(20 30 70 / 0.28)",
    },
    motif: {
      name: "Rising meter",
      what: "Four bars stepping up, filled one per stage (1 = ideation, 4 = published). The count of filled bars is the stage, so colour is never the only signal.",
      places: [
        "Stage chips (a mini meter before the label).",
        "Pulse: the Scheduled this week tile shows the week as bars that rise on days with a post.",
        "Empty state: four outlined bars waiting to fill.",
      ],
      moment: "Published moment: the four bars fill from the bottom, one after another (4 x 160 ms, 40 ms stagger). Publishing: the fourth bar fills and empties twice (2 x 900 ms) and stops.",
    },
  },
};

// Shared motion tokens (UI/UX KB kb_defaults; DESIGN.md caps: <=200 ms small, <=300 ms sheets and dialogs).
export const MOTION = {
  duration: {
    micro: { v: 100, job: "Hover and press feedback" },
    short: { v: 180, job: "Chip and card state change, card settling into a column" },
    medium: { v: 280, job: "Sheets and dialogs entering" },
    exit: { v: 150, job: "Anything leaving (exit is shorter than enter)" },
    moment: { v: 300, job: "The one published moment per screen" },
    inFlight: { v: 900, job: "One publishing cycle; runs at most twice, then stops" },
  },
  easing: {
    standard: [0.2, 0, 0, 1],
    enter: [0.05, 0.7, 0.1, 1],
    exit: [0.3, 0, 0.8, 0.15],
  },
};
