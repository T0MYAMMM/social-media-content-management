# Cadence — design direction (revamp, draft 1, 2026-12-01)

Dial: ENERGY 2 / RHYTHM 2 / MOTION 2 for the app (`/dashboard/admin`). The marketing site (`/`) may go to ENERGY 3 / RHYTHM 3.

Reading this as: a content-planning workspace for creators and small brand teams who run Instagram and Threads. The language is organic, bright and optimistic: a sunlit studio with fresh paper and a few coloured pencils, not a corporate dashboard. Dial ENERGY 2 / RHYTHM 2 / MOTION 2.

Status: this replaces the "editorial warm paper" direction in `app/globals.css` (cream, terracotta, Fraunces).

**Chosen direction (owner, 2026-12-01): B · Seed to Bloom.** Source of truth for values: `docs/design/directions/tokens-b.json` and `docs/design/directions/b.html`. Mint-white base, grape accent, Parkinsans (display) + Rubik (UI), stage-filled cards that keep their pastel in dark mode, motif seed → sprout → bud → bloom, leaf corner on the focal KPI tile and empty state only. The sections below remain the rules; where they leave a value open, tokens-b.json decides.

**Pipeline density (owner, 2026-12-02): quiet board.** The 40-card Figma test showed that filling every card was too loud, and the one Failed card was lost among the rest. On the Pipeline board, ordinary cards are plain surface cards that keep their stage glyph in the stage mark colour. The pastel fill is kept only for cards that need attention or are in flight (Failed, Publishing). Stage colour also stays in the column header glyph. Small sets (Pulse, under about 6 cards) keep stage-filled cards. Figma variant: `Pipeline card / Tone=Quiet`.

## Identity

- **Name:** Cadence. The product runs a content rhythm, from spark to published.
- **Personality:** cheerful, warm, encouraging, organised. A friendly studio partner that celebrates progress, without being childish or noisy.
- **Mood words:** bright future, sunlit, fresh, playful, organic.
- **Identity motif (to be designed in the directions):** a gesture that comes from *rhythm and growth*, used in a few places only. Examples to explore: a soft wave or beat line that marks progress through stages, or stage shapes that grow from seed (spark) to bloom (published). Pick one motif per direction, not all of them.

## Owner decisions (recorded per antislop R-37)

- **Pastel: kept, with a job.** Antislop flags a pastel palette with no function as a default tell. The owner chose *pastel as coding*: each pipeline stage and each content pillar gets one pastel hue, so colour carries information. Pastel is never decoration and never the whole screen.
- **Light and dark modes** from the start (the app already ships both).
- **Figma first.** Deliver the design system and two sample screens (Pulse, Pipeline) in a new Figma file. Porting tokens to code is a later phase.

## Palette rules

- **Base:** a bright, clean light surface (white or very light warm tint) with dark ink text. Not sterile grey, not beige paper.
- **One brand accent** for the primary action, focus and selection. It must be clearly more saturated than the pastels so it never gets lost among them.
- **Stage hues (pastel fills, deeper ink for text and icons on them):**

  | Stage (from `convex/schema.ts`) | Meaning | Hue family to explore |
  |---|---|---|
  | `ideation` (idea statuses: spark, exploring, approved, archived) | new, raw | sunny yellow |
  | `production` | being made | peach or coral |
  | `scheduled` | waiting for a date | sky or periwinkle |
  | `publishing` | in flight | same as scheduled, animated state |
  | `published` | done, live | mint or green |
  | `failed` | needs attention | uses the danger colour, not a pastel |

- **Pillar hues:** a second set of 6–8 pastel hues for brand pillars (`brandProfile.pillars`), clearly distinct from the stage hues or shown in a different form (for example dot plus label, never a full fill).
- **Contrast:** every text pair meets WCAG 2.2 AA (4.5:1 body, 3:1 large text and UI parts). Text on a pastel uses that hue's deep ink tone, never pure grey.
- **Forbidden as defaults (antislop-ui):** blue-purple or rainbow gradients, blurred radial orbs, glow on many elements, glass on more than 1–2 surfaces, background grids or dot grids (the current body dot pattern goes away).

## Shape and space

- **Organic, not pill-everything.** A small radius set with clear jobs: inputs and small controls stay modest, cards get a softer radius, and one or two hero shapes (empty states, onboarding, the motif) may use squircles or soft blobs.
- Shadows only mark elevation (popover, dialog, dragged card). Most surfaces sit flat and use a tint or a 1 px line.

## Typography

- Replace the editorial serif with a friendlier, rounder voice. Candidates must be open-licence (Google Fonts or similar) and have good weights for UI. Each direction proposes one display face and one UI face, or one variable family used for both.
- Display face appears once or twice per screen (page title, big numbers on Pulse).

## Motion

- Transitions and small celebrations: a card settling into a new stage column, a gentle "published" moment. Durations follow the UI/UX KB (motion-short ≤ 200 ms for small changes, ≤ 300 ms for sheets and dialogs). Respect `prefers-reduced-motion`.
- No parallax, no confetti on every action.

## Assets (antislop R-23)

- Logo: keep the wordmark "Cadence" set in the chosen type. Do not invent a new logo mark without asking the owner.
- People and avatars: initials-based avatars. No stock photos of people.
- Numbers on sample screens come from the app's seed data or are marked `[REAL DATA]`.

## Accessibility and platform

- Web app, responsive from 360 px to wide desktop. Target sizes 44 × 44 CSS px for touch.
- Colour is never the only signal: every stage also has a label and an icon or shape.
