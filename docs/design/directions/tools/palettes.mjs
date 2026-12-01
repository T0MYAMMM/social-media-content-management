// Palette source of truth for the three directions, written as "L C h" (OKLCH).
// build.mjs converts these to hex, checks every pair, and writes pages + tokens.

const tone = (L, C, h) => `${L} ${C} ${h}`;

// Pillar hues avoid the stage hue families (95-105 yellow, 45-60 peach, 205-240 sky, 145-165 mint)
// as far as 8 slots allow; pillars are only ever shown as dot + label, never as a fill.
const PILLAR_HUES = [
  ["rose", 12], ["berry", 345], ["lilac", 305], ["indigo", 275],
  ["teal", 192], ["leaf", 135], ["olive", 112], ["clay", 62],
];
const pillars = (light) =>
  PILLAR_HUES.map(([name, h]) =>
    light
      ? { name, tint: tone(0.94, 0.045, h), mark: tone(0.6, 0.13, h), ink: tone(0.42, 0.1, h) }
      : { name, tint: tone(0.33, 0.05, h), mark: tone(0.74, 0.12, h), ink: tone(0.9, 0.06, h) },
  );

export const PALETTES = {
  a: {
    light: {
      bg: tone(0.993, 0.01, 95), surface: tone(1, 0, 0), surface2: tone(0.972, 0.014, 95),
      line: tone(0.915, 0.012, 330), lineStrong: tone(0.6, 0.03, 330),
      ink: tone(0.25, 0.045, 330), inkMuted: tone(0.47, 0.035, 330),
      accent: tone(0.565, 0.215, 2), onAccent: tone(1, 0, 0), accentInk: tone(0.53, 0.2, 2), focus: tone(0.565, 0.215, 2),
      stage: {
        ideation: { fill: tone(0.94, 0.09, 98), ink: tone(0.41, 0.085, 72), mark: tone(0.6, 0.125, 75) },
        production: { fill: tone(0.925, 0.06, 55), ink: tone(0.43, 0.115, 40), mark: tone(0.6, 0.15, 45) },
        scheduled: { fill: tone(0.925, 0.05, 235), ink: tone(0.41, 0.11, 248), mark: tone(0.58, 0.13, 242) },
        published: { fill: tone(0.935, 0.065, 165), ink: tone(0.4, 0.085, 165), mark: tone(0.58, 0.12, 162) },
        failed: { fill: tone(0.945, 0.04, 25), ink: tone(0.46, 0.18, 26), mark: tone(0.56, 0.2, 27) },
      },
      danger: { solid: tone(0.55, 0.2, 27), onSolid: tone(1, 0, 0), tint: tone(0.945, 0.04, 25), ink: tone(0.46, 0.18, 26), text: tone(0.46, 0.18, 26) },
      warning: { tint: tone(0.95, 0.07, 85), ink: tone(0.43, 0.09, 68), mark: tone(0.62, 0.13, 72) },
      success: { tint: tone(0.945, 0.055, 152), ink: tone(0.41, 0.09, 152), mark: tone(0.58, 0.13, 152) },
      pillars: pillars(true),
    },
    dark: {
      bg: tone(0.19, 0.022, 330), surface: tone(0.235, 0.025, 330), surface2: tone(0.215, 0.022, 330),
      line: tone(0.33, 0.025, 330), lineStrong: tone(0.6, 0.03, 330),
      ink: tone(0.965, 0.012, 95), inkMuted: tone(0.78, 0.022, 330),
      accent: tone(0.74, 0.165, 2), onAccent: tone(0.2, 0.04, 330), accentInk: tone(0.79, 0.14, 2), focus: tone(0.79, 0.14, 2),
      stage: {
        ideation: { fill: tone(0.34, 0.055, 90), ink: tone(0.92, 0.09, 98), mark: tone(0.84, 0.13, 95) },
        production: { fill: tone(0.33, 0.055, 45), ink: tone(0.9, 0.06, 55), mark: tone(0.78, 0.11, 50) },
        scheduled: { fill: tone(0.33, 0.06, 245), ink: tone(0.9, 0.05, 235), mark: tone(0.76, 0.1, 238) },
        published: { fill: tone(0.33, 0.05, 165), ink: tone(0.9, 0.065, 165), mark: tone(0.78, 0.11, 162) },
        failed: { fill: tone(0.33, 0.075, 25), ink: tone(0.88, 0.07, 25), mark: tone(0.72, 0.16, 25) },
      },
      danger: { solid: tone(0.7, 0.17, 25), onSolid: tone(0.2, 0.04, 25), tint: tone(0.33, 0.075, 25), ink: tone(0.88, 0.07, 25), text: tone(0.88, 0.07, 25) },
      warning: { tint: tone(0.34, 0.06, 80), ink: tone(0.9, 0.09, 90), mark: tone(0.8, 0.13, 85) },
      success: { tint: tone(0.33, 0.05, 152), ink: tone(0.9, 0.07, 152), mark: tone(0.76, 0.12, 152) },
      pillars: pillars(false),
    },
  },
  b: {
    light: {
      bg: tone(0.985, 0.012, 150), surface: tone(1, 0, 0), surface2: tone(0.96, 0.016, 150),
      line: tone(0.91, 0.015, 160), lineStrong: tone(0.58, 0.03, 165),
      ink: tone(0.26, 0.035, 170), inkMuted: tone(0.46, 0.03, 170),
      accent: tone(0.5, 0.2, 300), onAccent: tone(1, 0, 0), accentInk: tone(0.5, 0.2, 300), focus: tone(0.5, 0.2, 300),
      stage: {
        ideation: { fill: tone(0.95, 0.07, 102), ink: tone(0.4, 0.075, 85), mark: tone(0.6, 0.11, 88) },
        production: { fill: tone(0.93, 0.05, 62), ink: tone(0.42, 0.1, 48), mark: tone(0.6, 0.13, 52) },
        scheduled: { fill: tone(0.935, 0.04, 225), ink: tone(0.4, 0.09, 240), mark: tone(0.58, 0.11, 235) },
        published: { fill: tone(0.935, 0.06, 145), ink: tone(0.39, 0.09, 148), mark: tone(0.58, 0.13, 145) },
        failed: { fill: tone(0.945, 0.04, 25), ink: tone(0.46, 0.18, 26), mark: tone(0.56, 0.2, 27) },
      },
      danger: { solid: tone(0.55, 0.2, 27), onSolid: tone(1, 0, 0), tint: tone(0.945, 0.04, 25), ink: tone(0.46, 0.18, 26), text: tone(0.46, 0.18, 26) },
      warning: { tint: tone(0.95, 0.07, 85), ink: tone(0.43, 0.09, 68), mark: tone(0.62, 0.13, 72) },
      success: { tint: tone(0.945, 0.055, 145), ink: tone(0.4, 0.09, 145), mark: tone(0.58, 0.13, 145) },
      pillars: pillars(true),
    },
    dark: {
      bg: tone(0.2, 0.022, 170), surface: tone(0.245, 0.024, 170), surface2: tone(0.225, 0.022, 170),
      line: tone(0.34, 0.025, 170), lineStrong: tone(0.6, 0.03, 170),
      ink: tone(0.96, 0.012, 150), inkMuted: tone(0.78, 0.025, 160),
      accent: tone(0.76, 0.13, 300), onAccent: tone(0.22, 0.05, 300), accentInk: tone(0.8, 0.11, 300), focus: tone(0.8, 0.11, 300),
      // Bloom keeps pastel card fills in dark mode ("lanterns"): same colour memory in both modes.
      // Stage labels therefore only ever sit on their own fill, never on the dark surface.
      stageInkOnSurface: false,
      stage: {
        ideation: { fill: tone(0.86, 0.075, 100), ink: tone(0.3, 0.06, 85), mark: tone(0.86, 0.1, 100) },
        production: { fill: tone(0.84, 0.06, 60), ink: tone(0.3, 0.08, 45), mark: tone(0.8, 0.09, 58) },
        scheduled: { fill: tone(0.84, 0.05, 228), ink: tone(0.3, 0.08, 245), mark: tone(0.78, 0.08, 230) },
        published: { fill: tone(0.85, 0.07, 148), ink: tone(0.29, 0.07, 150), mark: tone(0.8, 0.1, 148) },
        failed: { fill: tone(0.84, 0.06, 22), ink: tone(0.32, 0.12, 25), mark: tone(0.72, 0.16, 25) },
      },
      danger: { solid: tone(0.7, 0.17, 25), onSolid: tone(0.2, 0.04, 25), tint: tone(0.84, 0.06, 22), ink: tone(0.32, 0.12, 25), text: tone(0.78, 0.13, 25) },
      warning: { tint: tone(0.86, 0.08, 88), ink: tone(0.3, 0.06, 70), mark: tone(0.82, 0.12, 85) },
      success: { tint: tone(0.85, 0.07, 148), ink: tone(0.29, 0.07, 150), mark: tone(0.78, 0.12, 148) },
      pillars: pillars(false),
    },
  },
  c: {
    light: {
      bg: tone(0.985, 0.008, 240), surface: tone(1, 0, 0), surface2: tone(0.965, 0.012, 240),
      line: tone(0.91, 0.014, 250), lineStrong: tone(0.58, 0.035, 255),
      ink: tone(0.24, 0.045, 262), inkMuted: tone(0.46, 0.04, 260),
      accent: tone(0.53, 0.2, 264), onAccent: tone(1, 0, 0), accentInk: tone(0.5, 0.2, 264), focus: tone(0.53, 0.2, 264),
      stage: {
        ideation: { fill: tone(0.95, 0.085, 105), ink: tone(0.41, 0.08, 85), mark: tone(0.6, 0.12, 88) },
        production: { fill: tone(0.93, 0.055, 62), ink: tone(0.43, 0.11, 48), mark: tone(0.6, 0.14, 52) },
        scheduled: { fill: tone(0.935, 0.045, 205), ink: tone(0.41, 0.08, 215), mark: tone(0.58, 0.1, 210) },
        published: { fill: tone(0.94, 0.06, 160), ink: tone(0.4, 0.08, 160), mark: tone(0.58, 0.12, 158) },
        failed: { fill: tone(0.945, 0.04, 25), ink: tone(0.46, 0.18, 26), mark: tone(0.56, 0.2, 27) },
      },
      danger: { solid: tone(0.55, 0.2, 27), onSolid: tone(1, 0, 0), tint: tone(0.945, 0.04, 25), ink: tone(0.46, 0.18, 26), text: tone(0.46, 0.18, 26) },
      warning: { tint: tone(0.95, 0.07, 85), ink: tone(0.43, 0.09, 68), mark: tone(0.62, 0.13, 72) },
      success: { tint: tone(0.945, 0.055, 155), ink: tone(0.41, 0.09, 155), mark: tone(0.58, 0.13, 155) },
      pillars: pillars(true),
    },
    dark: {
      bg: tone(0.18, 0.03, 262), surface: tone(0.225, 0.034, 262), surface2: tone(0.205, 0.032, 262),
      line: tone(0.33, 0.035, 262), lineStrong: tone(0.6, 0.04, 262),
      ink: tone(0.965, 0.008, 240), inkMuted: tone(0.78, 0.03, 250),
      accent: tone(0.72, 0.14, 262), onAccent: tone(0.18, 0.04, 262), accentInk: tone(0.78, 0.12, 262), focus: tone(0.78, 0.12, 262),
      stage: {
        ideation: { fill: tone(0.34, 0.055, 95), ink: tone(0.93, 0.09, 105), mark: tone(0.86, 0.13, 100) },
        production: { fill: tone(0.33, 0.055, 50), ink: tone(0.9, 0.06, 62), mark: tone(0.79, 0.11, 55) },
        scheduled: { fill: tone(0.33, 0.055, 215), ink: tone(0.9, 0.05, 205), mark: tone(0.78, 0.09, 208) },
        published: { fill: tone(0.33, 0.05, 160), ink: tone(0.9, 0.065, 160), mark: tone(0.78, 0.11, 160) },
        failed: { fill: tone(0.33, 0.075, 25), ink: tone(0.88, 0.07, 25), mark: tone(0.72, 0.16, 25) },
      },
      danger: { solid: tone(0.7, 0.17, 25), onSolid: tone(0.2, 0.04, 25), tint: tone(0.33, 0.075, 25), ink: tone(0.88, 0.07, 25), text: tone(0.88, 0.07, 25) },
      warning: { tint: tone(0.34, 0.06, 80), ink: tone(0.9, 0.09, 90), mark: tone(0.8, 0.13, 85) },
      success: { tint: tone(0.33, 0.05, 155), ink: tone(0.9, 0.07, 155), mark: tone(0.76, 0.12, 155) },
      pillars: pillars(false),
    },
  },
};
