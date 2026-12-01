// Every text/background and UI/background pair the specimens use, with its WCAG 2.2 AA minimum.
// TEXT = 4.5 (body text), UI = 3 (non-text: borders, icons, focus rings, dots that carry meaning).
import { ok, contrast } from "./color.mjs";

const TEXT = 4.5, UI = 3;
const STAGES = ["ideation", "production", "scheduled", "published", "failed"];

/** Resolve a palette (strings) into {hex, oklch} leaves. */
export function resolve(p) {
  if (typeof p === "string") return ok(p);
  if (typeof p !== "object") return p;
  if (Array.isArray(p)) return p.map(resolve);
  return Object.fromEntries(Object.entries(p).map(([k, v]) => [k, k === "name" ? v : resolve(v)]));
}

/** Build the pair list for one mode of one direction. `extra` adds direction-specific pairs. */
export function pairsFor(m, extra = []) {
  const P = [];
  const add = (use, fgName, fg, bgName, bg, min) => P.push({ use, fgName, bgName, fg: fg.hex, bg: bg.hex, min, ratio: contrast(fg.hex, bg.hex) });
  for (const [bn, b] of [["bg", m.bg], ["surface", m.surface], ["surface2", m.surface2]]) {
    add("Body text", "ink", m.ink, bn, b, TEXT);
    add("Secondary text, placeholders", "inkMuted", m.inkMuted, bn, b, TEXT);
  }
  add("Primary button label", "onAccent", m.onAccent, "accent", m.accent, TEXT);
  add("Links, selected labels", "accentInk", m.accentInk, "surface", m.surface, TEXT);
  add("Links, selected labels", "accentInk", m.accentInk, "bg", m.bg, TEXT);
  add("Primary button edge vs page", "accent", m.accent, "bg", m.bg, UI);
  add("Input and secondary button border", "lineStrong", m.lineStrong, "surface", m.surface, UI);
  add("Input and secondary button border", "lineStrong", m.lineStrong, "bg", m.bg, UI);
  add("Outline art, skeleton edge on a column", "lineStrong", m.lineStrong, "surface2", m.surface2, UI);
  add("Focus ring", "focus", m.focus, "bg", m.bg, UI);
  add("Focus ring", "focus", m.focus, "surface", m.surface, UI);
  for (const s of STAGES) {
    const st = m.stage[s];
    add(`Stage ${s}: label on its fill`, `${s}.ink`, st.ink, `${s}.fill`, st.fill, TEXT);
    if (m.stageInkOnSurface !== false) add(`Stage ${s}: label on a card`, `${s}.ink`, st.ink, "surface", m.surface, TEXT);
    add(`Stage ${s}: icon/motif mark on a card`, `${s}.mark`, st.mark, "surface", m.surface, UI);
    add(`Stage ${s}: icon/motif mark on page`, `${s}.mark`, st.mark, "bg", m.bg, UI);
    add(`Stage ${s}: icon/motif mark on a column`, `${s}.mark`, st.mark, "surface2", m.surface2, UI);
  }
  add("Danger button label", "danger.onSolid", m.danger.onSolid, "danger.solid", m.danger.solid, TEXT);
  add("Danger message", "danger.ink", m.danger.ink, "danger.tint", m.danger.tint, TEXT);
  add("Error text on a card or under a field", "danger.text", m.danger.text, "surface", m.surface, TEXT);
  add("Danger button edge", "danger.solid", m.danger.solid, "surface", m.surface, UI);
  add("Warning message", "warning.ink", m.warning.ink, "warning.tint", m.warning.tint, TEXT);
  add("Warning icon", "warning.mark", m.warning.mark, "surface", m.surface, UI);
  add("Success message", "success.ink", m.success.ink, "success.tint", m.success.tint, TEXT);
  add("Success icon", "success.mark", m.success.mark, "surface", m.surface, UI);
  for (const pl of m.pillars) {
    add(`Pillar ${pl.name}: dot on card`, `pillar.${pl.name}.mark`, pl.mark, "surface", m.surface, UI);
    add(`Pillar ${pl.name}: dot on page`, `pillar.${pl.name}.mark`, pl.mark, "bg", m.bg, UI);
    add(`Pillar ${pl.name}: tag text on tint`, `pillar.${pl.name}.ink`, pl.ink, `pillar.${pl.name}.tint`, pl.tint, TEXT);
  }
  for (const f of extra) f(m, add, { TEXT, UI });
  return P;
}
