// Builds a.html / b.html / c.html, tokens-*.json and contrast-*.csv from palettes.mjs + directions.mjs.
// Refuses to write anything if a single colour pair is below its WCAG 2.2 AA minimum.
// Usage: node docs/design/directions/tools/build.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PALETTES } from "./palettes.mjs";
import { DIRECTIONS, MOTION } from "./directions.mjs";
import { resolve, pairsFor } from "./pairs.mjs";
import { glyph, weekArt, emptyArt } from "./glyphs.mjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STAGES = ["ideation", "production", "scheduled", "publishing", "published", "failed"];
const STAGE_LABEL = { ideation: "Ideation", production: "Production", scheduled: "Scheduled", publishing: "Publishing", published: "Published", failed: "Failed" };
const SEED_PILLARS = ["Productivity systems", "Creator growth", "Behind-the-scenes", "Honest lessons"];
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------- colour variables ----------
function cssVars(m) {
  const v = {
    bg: m.bg, surface: m.surface, surface2: m.surface2, line: m.line, "line-strong": m.lineStrong,
    ink: m.ink, "ink-muted": m.inkMuted, accent: m.accent, "on-accent": m.onAccent, "accent-ink": m.accentInk, focus: m.focus,
    "danger-solid": m.danger.solid, "danger-on": m.danger.onSolid, "danger-tint": m.danger.tint, "danger-ink": m.danger.ink, "danger-text": m.danger.text,
    "warn-tint": m.warning.tint, "warn-ink": m.warning.ink, "warn-mark": m.warning.mark,
    "ok-tint": m.success.tint, "ok-ink": m.success.ink, "ok-mark": m.success.mark,
  };
  for (const s of ["ideation", "production", "scheduled", "published", "failed"])
    for (const k of ["fill", "ink", "mark"]) v[`st-${s}-${k}`] = m.stage[s][k];
  m.pillars.forEach((p, i) => { for (const k of ["tint", "mark", "ink"]) v[`pl-${i}-${k}`] = p[k]; });
  return Object.entries(v).map(([k, c]) => `--${k}:${c.hex};`).join("");
}

// ---------- direction-specific CSS ----------
const DIR_CSS = {
  a: `
  .lane{background:var(--sf);color:var(--si);border-radius:24px;padding:14px}
  .lane-head{color:var(--si)}
  .card{background:var(--surface);border:1px solid var(--line);border-radius:16px}
  .chip{border-radius:6px}
  .kpi{border-radius:16px;border:1px solid var(--line);background:var(--surface)}
  .kpi.focal{background:var(--surface)}
  .btn{border-radius:10px} .field input{border-radius:10px}
  .empty{border-radius:32px;background:var(--surface2);position:relative;padding-top:56px;overflow:hidden}
  .empty .wave-top{position:absolute;left:0;right:0;top:0;width:100%;height:28px;display:block}
  .panel{border-radius:24px}
  .card.moment .wave.draw{stroke-dasharray:1;stroke-dashoffset:1;animation:draw var(--d-moment) var(--e-enter) forwards}
  .card[data-stage=publishing] .travel{animation:travel var(--d-flight) var(--e-standard) 2}
  .mini-lane{background:var(--sf);color:var(--si);border-radius:16px}
  @keyframes draw{to{stroke-dashoffset:0}}
  @keyframes travel{0%{transform:translate(-15px,3px)}100%{transform:translate(2.6px,3px)}}
  `,
  b: `
  .lane{background:var(--surface2);border-radius:28px;padding:14px}
  .card{background:var(--sf);color:var(--si);border-radius:22px;border:0}
  .card .meta,.card .card-title,.card .err{color:var(--si)}
  .mini-lane{background:var(--surface2);border-radius:18px}
  .mini-head svg{color:var(--sm)}
  .mini-body i{background:var(--sf);border:0;border-radius:8px}
  .card .chip{background:transparent;box-shadow:inset 0 0 0 1.5px currentColor}
  .chip{border-radius:999px}
  .kpi{border-radius:22px;background:var(--surface);border:1px solid var(--line)}
  .kpi.focal{border-radius:28px 8px 28px 8px}
  .btn{border-radius:12px} .field input{border-radius:12px}
  .empty{border-radius:28px;background:var(--surface)}
  .empty-shape{width:120px;height:120px;border-radius:40px 10px 40px 10px;background:var(--st-ideation-fill);color:var(--st-ideation-ink);display:grid;place-items:center;margin:0 auto 4px}
  .panel{border-radius:28px}
  .card.moment .petals{transform-origin:12px 12px;animation:bloom var(--d-moment) var(--e-enter)}
  .card[data-stage=publishing] .open{transform-origin:12px 14px;animation:breathe var(--d-flight) var(--e-standard) 2 alternate}
  @keyframes bloom{from{transform:scale(.4) rotate(-30deg);opacity:.2}to{transform:none;opacity:1}}
  @keyframes breathe{from{transform:scale(.86)}to{transform:scale(1.06)}}
  `,
  c: `
  .lane{background:var(--surface2);border-radius:20px;padding:0 0 14px}
  .lane-head{background:var(--sf);color:var(--si);border-radius:20px 20px 0 0;padding:12px 14px;margin-bottom:12px}
  .lane .cards{padding:0 14px}
  .card{background:var(--surface);border:1px solid var(--line);border-radius:12px}
  .chip svg,.dot-pair svg{width:18px;height:18px}
  .mini-lane{background:var(--surface2);border-radius:14px}
  .mini-head{background:var(--sf);color:var(--si)}
  .mini-body{padding-top:10px}
  .chip{border-radius:6px}
  .kpi{border-radius:12px;border:1px solid var(--line);background:var(--surface)}
  .btn{border-radius:8px} .field input{border-radius:8px}
  .empty{border-radius:28px;background:var(--surface);border:1px solid var(--line)}
  .panel{border-radius:20px}
  .card.moment .rise{transform-box:fill-box;transform-origin:bottom;animation:rise 160ms var(--e-enter) both}
  .card.moment .rise:nth-of-type(2){animation-delay:40ms}.card.moment .rise:nth-of-type(3){animation-delay:80ms}.card.moment .rise:nth-of-type(4){animation-delay:120ms}
  .card[data-stage=publishing] .flight{transform-box:fill-box;transform-origin:bottom;animation:rise var(--d-flight) var(--e-standard) 2 alternate}
  .week-art .day-bar{transform-box:fill-box;transform-origin:bottom}
  @keyframes rise{from{transform:scaleY(.15)}to{transform:none}}
  `,
};

// ---------- page sections ----------
function stageChip(d, s) {
  return `<span class="chip" data-stage="${s}">${glyph(d, s)}<span>${STAGE_LABEL[s]}</span></span>`;
}

function pulse(d, D) {
  return `
<section id="pulse" aria-labelledby="pulse-h">
  <h2 id="pulse-h">Sample: Pulse</h2>
  <p class="lede">The home screen answers one question: what goes out next. The focal tile carries the motif; the other three stay quiet.</p>
  <div class="app panel">
    <div class="greet">
      <h3 class="display">Good to see you</h3>
      <p class="muted">Tuesday 1 December</p>
    </div>
    <div class="kpis">
      <div class="kpi focal">
        <p class="kpi-label">Scheduled this week</p>
        <p class="kpi-num display">3</p>
        ${weekArt(d)}
        <div class="days" aria-hidden="true"><span>Mon</span><span class="today">Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
        <p class="caption muted">Wed 2, Thu 3 and Fri 4 Dec <span class="real">[REAL DATA]</span></p>
      </div>
      <div class="kpi">
        <p class="kpi-label">Drafts</p>
        <p class="kpi-num display-sm">7</p>
        <p class="caption split"><span class="dot-pair" data-stage="ideation">${glyph(d, "ideation", 14)}4 Ideation</span><span class="dot-pair" data-stage="production">${glyph(d, "production", 14)}3 Production</span></p>
        <p class="caption muted"><span class="real">[REAL DATA]</span></p>
      </div>
      <div class="kpi">
        <p class="kpi-label">Unread interactions</p>
        <p class="kpi-num display-sm">9</p>
        <p class="caption muted">Comments, replies, mentions and DMs <span class="real">[REAL DATA]</span></p>
      </div>
      <div class="kpi">
        <p class="kpi-label">Total followers</p>
        <p class="kpi-num display-sm">15.6K</p>
        <p class="caption muted">12,480 Instagram, 3,120 Threads <span class="real">[REAL DATA]</span></p>
      </div>
    </div>
    <p class="caption muted source">Numbers come from the demo seed in <code>convex/seed.ts</code>; replace with live values. Marked <span class="real">[REAL DATA]</span> until then.</p>
  </div>
</section>`;
}

function card(d, { id, stage, title, meta, when, error }) {
  return `
      <article class="card" id="${id}" data-stage="${stage}">
        <div class="card-top">${stageChip(d, stage)}<span class="meta when">${when}</span></div>
        <h4 class="card-title">${title}</h4>
        <p class="meta">${meta}</p>
        ${error ? `<p class="err">${error}</p><div class="card-actions"><button type="button" class="btn btn-secondary btn-sm" data-retry="${id}">Retry now</button></div>` : ""}
      </article>`;
}

function pipeline(d, D) {
  return `
<section id="pipeline" aria-labelledby="pipeline-h">
  <h2 id="pipeline-h">Sample: Pipeline column</h2>
  <p class="lede">${esc(D.stageApplication)} Publishing and Failed live in the Scheduled column, as they do in the app. Try <strong>Retry now</strong> to see the in-flight state and the published moment.</p>
  <div class="pipe-wrap">
    <div class="lane" data-stage="scheduled">
      <div class="lane-head">
        <h3 class="lane-title">${glyph(d, "scheduled", 18)}<span>Scheduled</span></h3>
        <span class="count" aria-label="3 posts">3</span>
      </div>
      <div class="cards">
${card(d, { id: `${d}-c1`, stage: "scheduled", title: "Hook formula post", meta: "Instagram, Post", when: "Wed 2 Dec" })}
${card(d, { id: `${d}-c2`, stage: "publishing", title: "Repurposing loop carousel", meta: "Instagram, Carousel", when: "Sending now" })}
${card(d, { id: `${d}-c3`, stage: "failed", title: "Threads vs IG thread", meta: "Threads, Thread", when: "Was due Tue 1 Dec", error: "Couldn't publish. Retry, or move it back to Production to fix it." })}
      </div>
    </div>
    <div class="pipe-notes">
      <h3 class="board-h">The whole board at a glance</h3>
      <ul class="board">${[["ideation", 4], ["production", 3], ["scheduled", 3], ["published", 4]].map(([s, n]) => `<li class="mini-lane" data-stage="${s}"><span class="mini-head">${glyph(d, s, 18)}<span>${STAGE_LABEL[s]}</span><b>${n}</b></span><span class="mini-body" aria-hidden="true">${"<i></i>".repeat(n)}</span></li>`).join("")}</ul>
      <p class="caption muted">Column counts from the seed <span class="real">[REAL DATA]</span>.</p>
      <p class="caption muted">Card stages were varied for this specimen; in the seed all three are Scheduled.</p>
      <p class="status-line" role="status" aria-live="polite" id="${d}-pipe-status"></p>
    </div>
  </div>
</section>`;
}

function components(d, D) {
  return `
<section id="components" aria-labelledby="comp-h">
  <h2 id="comp-h">Components</h2>
  <div class="comp-grid">
    <div class="panel block">
      <h3>Stage chips</h3>
      <p class="caption muted">Label and glyph always travel together, so colour is never the only signal.</p>
      <div class="chips">${STAGES.map((s) => stageChip(d, s)).join("")}</div>
    </div>
    <div class="panel block">
      <h3>Brand pillars</h3>
      <p class="caption muted">Dot plus label only, never a fill, so pillars never read as stages. Pillar names from the seed brand profile.</p>
      <ul class="pillars">${SEED_PILLARS.map((p, i) => `<li><span class="pdot" style="background:var(--pl-${[0, 2, 4, 7][i]}-mark)"></span>${p}</li>`).join("")}</ul>
    </div>
    <div class="panel block">
      <h3>Buttons</h3>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" data-say="Specimen only: nothing was scheduled.">Schedule post</button>
        <button type="button" class="btn btn-secondary" data-say="Specimen only: the draft stays on this page.">Save as draft</button>
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" disabled>Schedule post</button>
        <span class="caption muted">Disabled until a date is picked</span>
      </div>
      <p class="status-line" role="status" aria-live="polite" id="${d}-btn-status"></p>
    </div>
    <div class="panel block">
      <h3>Input</h3>
      <form class="field" novalidate id="${d}-form">
        <label for="${d}-title">Post title</label>
        <input id="${d}-title" name="title" type="text" placeholder="Name this post" autocomplete="off" aria-describedby="${d}-help ${d}-err">
        <p class="caption muted" id="${d}-help">Shown on the Pipeline card.</p>
        <p class="field-err" id="${d}-err" hidden>Add a title so you can find this post later.</p>
        <button type="submit" class="btn btn-secondary">Save title</button>
        <p class="note ok" id="${d}-ok" role="status" hidden></p>
      </form>
    </div>
    <div class="panel block empty-block">
      <h3>Empty state</h3>
      <div class="empty">
        ${d === "a" ? `<svg class="wave-top" viewBox="0 0 400 28" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M0 28V14 Q50 0 100 14 T200 14 T300 14 T400 14 V28Z" fill="var(--surface)"/></svg>` : ""}
        ${emptyArt(d)}
        <p class="empty-title">No ideas in Ideation yet</p>
        <p class="caption muted">Capture a spark and it lands here, ready to grow into a post.</p>
        <button type="button" class="btn btn-primary" data-focus="${d}-title">Add an idea</button>
      </div>
    </div>
    <div class="panel block">
      <h3>Loading and error</h3>
      <div class="loading" aria-busy="true">
        <p class="caption muted">Loading the Scheduled column</p>
        <div class="skel"></div><div class="skel short"></div>
      </div>
      <div class="note danger" id="${d}-err-banner">
        <p><strong>Couldn't load your pipeline.</strong> Check your connection, then try again.</p>
        <button type="button" class="btn btn-danger btn-sm" data-reload="${d}">Try again</button>
      </div>
      <p class="note warn"><strong>May already be live.</strong> Check Instagram before you publish this again.</p>
    </div>
  </div>
</section>`;
}

function swatch(name, c, textOn) {
  return `<div class="sw"><span class="sw-chip" style="background:${c.hex}${textOn ? `;color:${textOn.hex}` : ""}">${textOn ? "Aa" : ""}</span><span class="sw-name">${name}</span><code>${c.hex}</code></div>`;
}
function palettePanel(mode, m) {
  const st = ["ideation", "production", "scheduled", "published", "failed"]
    .map((s) => `<div class="sw-stage" style="background:${m.stage[s].fill.hex};color:${m.stage[s].ink.hex}"><span class="sw-dot" style="background:${m.stage[s].mark.hex}"></span><b>${STAGE_LABEL[s]}</b><code>fill ${m.stage[s].fill.hex}</code><code>ink ${m.stage[s].ink.hex}</code><code>mark ${m.stage[s].mark.hex}</code></div>`)
    .join("");
  const pl = m.pillars.map((p) => `<div class="sw-pl"><span class="sw-dot" style="background:${p.mark.hex}"></span>${p.name}<code>${p.mark.hex}</code></div>`).join("");
  return `
    <div class="pal" style="background:${m.bg.hex};color:${m.ink.hex};border-color:${m.line.hex}">
      <h3 style="color:${m.ink.hex}">${mode === "light" ? "Light" : "Dark"}</h3>
      <div class="sw-grid">
        ${swatch("bg", m.bg, m.ink)}${swatch("surface", m.surface, m.ink)}${swatch("surface-2", m.surface2, m.ink)}
        ${swatch("line", m.line)}${swatch("line-strong", m.lineStrong)}${swatch("ink", m.ink)}${swatch("ink-muted", m.inkMuted)}
        ${swatch("accent", m.accent, m.onAccent)}${swatch("accent-ink", m.accentInk)}
        ${swatch("danger", m.danger.solid, m.danger.onSolid)}${swatch("warning", m.warning.tint, m.warning.ink)}${swatch("success", m.success.tint, m.success.ink)}
      </div>
      <p class="pal-sub" style="color:${m.inkMuted.hex}">Stages: pastel fill, deep ink, mark (icons and motif)</p>
      <div class="sw-stages">${st}</div>
      <p class="pal-sub" style="color:${m.inkMuted.hex}">Pillar dots (8 slots)</p>
      <div class="sw-pls" style="color:${m.ink.hex}">${pl}</div>
    </div>`;
}

function palette(d, light, dark) {
  return `
<section id="palette" aria-labelledby="pal-h">
  <h2 id="pal-h">Palette</h2>
  <p class="lede">Values are authored in OKLCH (see the tokens file) and shown here as the sRGB hex the browser renders. Both modes are drawn side by side, whatever the page theme.</p>
  <div class="pal-wrap">${palettePanel("light", light)}${palettePanel("dark", dark)}</div>
</section>`;
}

function contrastSection(d, pl, pd) {
  const key = (p) => `${p.use}|${p.fgName}|${p.bgName}`;
  const darkMap = new Map(pd.map((p) => [key(p), p]));
  const all = [...pl, ...pd];
  const lowText = Math.min(...all.filter((p) => p.min === 4.5).map((p) => p.ratio));
  const lowUi = Math.min(...all.filter((p) => p.min === 3).map((p) => p.ratio));
  const cell = (p) =>
    p ? `<td><span class="cs" style="background:${p.bg};color:${p.fg}">${p.min === 3 ? "&#9679;" : "Aa"}</span> ${p.ratio.toFixed(2)}:1</td>` : `<td class="muted">not used</td>`;
  const rows = pl.map((p) => {
    const q = darkMap.get(key(p));
    const pass = p.ratio >= p.min && (!q || q.ratio >= q.min);
    return `<tr><td>${esc(p.use)}</td><td><code>${esc(p.fgName)}</code> on <code>${esc(p.bgName)}</code></td>${cell(p)}${cell(q)}<td>${p.min}:1</td><td>${pass ? "Pass" : "FAIL"}</td></tr>`;
  }).join("");
  return `
<section id="contrast" aria-labelledby="con-h">
  <h2 id="con-h">Contrast</h2>
  <p class="lede">Every pair the components use, computed with the WCAG 2.2 formula from the rendered hex (script: <code>tools/build.mjs</code>). Text needs 4.5:1; icons, borders, dots and focus rings need 3:1. ${pl.length} light and ${pd.length} dark pairs, all pass. Lowest text pair ${lowText.toFixed(2)}:1, lowest non-text pair ${lowUi.toFixed(2)}:1.</p>
  <details class="panel con">
    <summary>Show all ${pl.length + pd.length} pairs</summary>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">Used for</th><th scope="col">Pair</th><th scope="col">Light</th><th scope="col">Dark</th><th scope="col">Needs</th><th scope="col">Result</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </details>
</section>`;
}

function typeShape(d, D) {
  const t = D.type;
  const specimen = (k, sample) => {
    const s = t[k];
    return `<div class="ts"><p class="ts-meta caption muted">${k}: ${s.font === "display" ? D.fonts.display.family : D.fonts.ui.family} ${s.weight}, ${s.size}/${s.line}${s.mobileSize ? ` (mobile ${s.mobileSize}/${s.mobileLine})` : ""}, tracking ${s.tracking}em. ${s.use}</p><p class="t-${k}">${sample}</p></div>`;
  };
  return `
<section id="type-shape" aria-labelledby="ts-h">
  <h2 id="ts-h">Type, shape and motion</h2>
  <div class="ts-grid">
    <div class="panel block">
      <h3>Type</h3>
      <p class="caption muted">Display: ${D.fonts.display.family}. ${esc(D.fonts.display.reason)}<br>UI: ${D.fonts.ui.family}. ${esc(D.fonts.ui.reason)} Both are open licence (SIL OFL) on Google Fonts.</p>
      ${specimen("display", "Cadence")}
      ${specimen("title", "Scheduled this week")}
      ${specimen("body", "Saves beat likes. Write the hook for the person who will come back to this post.")}
      ${specimen("caption", "Instagram, Carousel. Wed 2 Dec")}
    </div>
    <div class="panel block">
      <h3>Radius</h3>
      <ul class="radii">${D.radius.map((r) => `<li><span class="rbox" style="border-radius:${typeof r.v === "number" ? Math.min(r.v, 28) + "px" : r.v}"></span><span><b>${r.key}</b> ${typeof r.v === "number" ? (r.v === 999 ? "pill" : r.v + " px") : r.v}<br><span class="caption muted">${esc(r.job)}</span></span></li>`).join("")}</ul>
      <h3>Elevation</h3>
      <ul class="plain">${D.elevation.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>
      <div class="lift-demo"><div class="card demo-drag" data-stage="production">Dragged card (level 1)</div></div>
    </div>
    <div class="panel block">
      <h3>Motif: ${esc(D.motif.name)}</h3>
      <p>${esc(D.motif.what)}</p>
      <ol class="plain num">${D.motif.places.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
      <p class="caption muted">${esc(D.motif.moment)}</p>
      <h3>Motion</h3>
      <ul class="plain">${Object.entries(MOTION.duration).map(([k, v]) => `<li><b>${k}</b> ${v.v} ms: ${esc(v.job)}</li>`).join("")}</ul>
      <p class="caption muted">Easing: standard cubic-bezier(${MOTION.easing.standard}), enter (${MOTION.easing.enter}), exit (${MOTION.easing.exit}). Everything stops under prefers-reduced-motion.</p>
    </div>
  </div>
</section>`;
}

// ---------- full page ----------
function page(d) {
  const D = DIRECTIONS[d];
  const light = resolve(PALETTES[d].light), dark = resolve(PALETTES[d].dark);
  const pl = pairsFor(light), pd = pairsFor(dark);
  const fontsHref = `https://fonts.googleapis.com/css2?family=${D.fonts.display.query}&family=${D.fonts.ui.query}&display=swap`;
  const t = D.type;
  const font = (k) => (t[k].font === "display" ? "var(--font-display)" : "var(--font-ui)");
  const others = ["a", "b", "c"].filter((x) => x !== d);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cadence direction ${D.letter}: ${D.name}</title>
<meta name="description" content="${esc(D.oneLine)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${fontsHref}">
<script>
(function(){var t=null;try{t=localStorage.getItem("cadence-direction-theme")}catch(e){}
var q=new URLSearchParams(location.search).get("theme");if(q==="light"||q==="dark")t=q;
if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
document.documentElement.setAttribute("data-theme",t);})();
</script>
<style>
:root{${cssVars(light)}color-scheme:light;
  --font-display:"${D.fonts.display.family}",${D.fonts.display.fallback};--font-ui:"${D.fonts.ui.family}",${D.fonts.ui.fallback};
  --d-micro:${MOTION.duration.micro.v}ms;--d-short:${MOTION.duration.short.v}ms;--d-medium:${MOTION.duration.medium.v}ms;--d-moment:${MOTION.duration.moment.v}ms;--d-flight:${MOTION.duration.inFlight.v}ms;
  --e-standard:cubic-bezier(${MOTION.easing.standard});--e-enter:cubic-bezier(${MOTION.easing.enter});--e-exit:cubic-bezier(${MOTION.easing.exit});
  --shadow-drag:${D.shadows.drag};--shadow-overlay:${D.shadows.overlay};}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${cssVars(dark)}color-scheme:dark}}
:root[data-theme="dark"]{${cssVars(dark)}color-scheme:dark;--shadow-drag:0 2px 4px rgb(0 0 0/.35),0 14px 28px -10px rgb(0 0 0/.6);--shadow-overlay:0 4px 8px rgb(0 0 0/.35),0 24px 48px -16px rgb(0 0 0/.65)}
[data-stage=ideation]{--sf:var(--st-ideation-fill);--si:var(--st-ideation-ink);--sm:var(--st-ideation-mark)}
[data-stage=production]{--sf:var(--st-production-fill);--si:var(--st-production-ink);--sm:var(--st-production-mark)}
[data-stage=scheduled],[data-stage=publishing]{--sf:var(--st-scheduled-fill);--si:var(--st-scheduled-ink);--sm:var(--st-scheduled-mark)}
[data-stage=published]{--sf:var(--st-published-fill);--si:var(--st-published-ink);--sm:var(--st-published-mark)}
[data-stage=failed]{--sf:var(--st-failed-fill);--si:var(--st-failed-ink);--sm:var(--st-failed-mark)}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--font-ui);font-size:${t.body.size}px;line-height:${t.body.line}px;-webkit-font-smoothing:antialiased}
a,button,summary,label[for],select{cursor:pointer}
button:disabled{cursor:not-allowed}
:focus-visible{outline:2px solid var(--focus);outline-offset:2px;border-radius:4px}
a{color:var(--accent-ink);text-underline-offset:3px}
code{font-size:.86em}
h1,h2,h3,h4,p{margin:0}
.wrap{max-width:1200px;margin:0 auto;padding:0 32px}
.display,.t-display{font-family:var(--font-display);font-size:${t.display.size}px;line-height:${t.display.line}px;font-weight:${t.display.weight};letter-spacing:${t.display.tracking}em}
.display-sm{font-family:var(--font-display);font-size:32px;line-height:36px;font-weight:${t.display.weight};letter-spacing:${t.display.tracking}em}
.t-title,h3{font-family:${font("title")};font-size:${t.title.size}px;line-height:${t.title.line}px;font-weight:${t.title.weight};letter-spacing:${t.title.tracking}em}
.t-body{font-size:${t.body.size}px;line-height:${t.body.line}px}
.caption,.t-caption,.meta{font-size:${t.caption.size}px;line-height:${t.caption.line}px;font-weight:${t.caption.weight};letter-spacing:${t.caption.tracking}em}
.muted{color:var(--ink-muted)}
.real{font-weight:600;color:var(--ink-muted);white-space:nowrap}
/* header */
.top{border-bottom:1px solid var(--line);background:var(--bg)}
.top .wrap{display:flex;flex-wrap:wrap;align-items:center;gap:8px 24px;padding-top:12px;padding-bottom:12px}
.brand{display:flex;align-items:baseline;gap:12px;margin-right:auto}
.wordmark{font-family:var(--font-display);font-weight:${t.display.weight};font-size:26px;line-height:32px;letter-spacing:${t.display.tracking}em;color:var(--ink);text-decoration:none}
.dir-tag{font-size:13px;color:var(--ink-muted)}
nav ul{display:flex;flex-wrap:wrap;gap:0 4px;list-style:none;margin:0;padding:0}
nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 10px;color:var(--ink);text-decoration:none;font-size:14px;font-weight:500;border-radius:8px}
nav a:hover{background:var(--surface2)}
.theme-btn{min-height:44px}
/* intro */
.intro{padding:48px 0 16px;display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:32px;align-items:start}
.intro h1{margin-bottom:16px}
.intro p+p{margin-top:12px}
.read{font-style:italic;color:var(--ink-muted)}
.facts{padding:20px}
.facts dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:8px 16px;font-size:14px;line-height:20px}
.facts dt{font-weight:600}
.facts dd{margin:0;color:var(--ink-muted)}
.dials{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.dial{font-size:13px;line-height:18px;padding:5px 10px;border:1px solid var(--line-strong);border-radius:6px;color:var(--ink)}
.others{margin-top:12px;font-size:14px}
section{padding:40px 0}
section>h2{font-family:var(--font-ui);font-size:${t.title.size + 4}px;line-height:32px;font-weight:700;margin-bottom:8px;letter-spacing:-0.01em}
.lede{max-width:72ch;color:var(--ink-muted);margin-bottom:20px}
.panel{background:var(--surface);border:1px solid var(--line)}
.block{padding:20px;display:flex;flex-direction:column;gap:12px}
/* pulse */
.app{padding:24px;background:var(--surface2);border-color:var(--line)}
.greet{margin-bottom:20px}
.kpis{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:12px}
.kpi{padding:16px;display:flex;flex-direction:column;gap:6px;min-width:0}
.kpi-label{font-size:14px;line-height:20px;font-weight:600}
.kpi-num{margin:2px 0}
.kpi.focal .kpi-num{font-size:${t.display.size}px;line-height:${t.display.line}px}
.week-art{width:100%;height:auto;display:block;margin-top:6px}
.days{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;font-size:12px;line-height:16px;color:var(--ink-muted)}
.days .today{color:var(--ink);font-weight:700;text-decoration:underline;text-underline-offset:3px}
.split{display:flex;flex-wrap:wrap;gap:4px 12px}
.dot-pair{display:inline-flex;align-items:center;gap:4px;color:var(--ink)}
.dot-pair svg{color:var(--sm)}
.source{margin-top:14px}
/* pipeline */
.pipe-wrap{display:grid;grid-template-columns:minmax(0,360px) minmax(0,1fr);gap:24px;align-items:start}
.lane-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.lane-title{display:flex;align-items:center;gap:8px;font-family:var(--font-ui);font-size:16px;line-height:24px;font-weight:650}
.count{font-size:13px;font-weight:700;min-width:28px;height:24px;display:inline-grid;place-items:center;border-radius:12px;border:1.5px solid currentColor}
.cards{display:flex;flex-direction:column;gap:10px}
.card{padding:14px;display:flex;flex-direction:column;gap:6px;transition:background-color var(--d-short) var(--e-standard),box-shadow var(--d-short) var(--e-standard)}
.card-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.card-title{font-size:16px;line-height:22px;font-weight:600}
.card .meta{color:var(--ink-muted)}
.err{font-size:13px;line-height:18px;color:var(--danger-text)}
.card[data-stage=failed] .err{font-weight:500}
.card-actions{display:flex;gap:8px;margin-top:4px}
.chip{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px 0 8px;background:var(--sf);color:var(--si);font-size:12px;line-height:16px;font-weight:600;white-space:nowrap;transition:background-color var(--d-short) var(--e-standard),color var(--d-short) var(--e-standard)}
.chip svg{flex:none}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.pipe-notes{display:flex;flex-direction:column;gap:8px;padding-top:4px}
.board-h{font-size:16px;line-height:24px}
.board{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.mini-lane{display:flex;flex-direction:column;min-width:0;overflow:hidden}
.mini-head{display:flex;align-items:center;gap:6px;font-size:13px;line-height:18px;font-weight:650;padding:10px}
.mini-head b{margin-left:auto}
.mini-body{display:flex;flex-direction:column;gap:6px;padding:0 10px 10px}
.mini-body i{display:block;height:18px;border-radius:5px;background:var(--surface);border:1px solid var(--line)}
.status-line{min-height:24px;font-size:14px;color:var(--ink)}
/* components */
.comp-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.pillars{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;font-size:14px}
.pillars li{display:flex;align-items:center;gap:10px}
.pdot{width:12px;height:12px;border-radius:50%;flex:none}
.btn-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.btn{font:inherit;font-weight:600;font-size:15px;min-height:44px;padding:0 18px;border:0;display:inline-flex;align-items:center;justify-content:center;gap:8px;transition:background-color var(--d-micro) var(--e-standard),transform var(--d-micro) var(--e-standard)}
.btn-sm{min-height:44px;font-size:14px;padding:0 14px}
.btn-primary{background:var(--accent);color:var(--on-accent)}
.btn-primary:hover{background:color-mix(in oklab,var(--accent) 86%,var(--ink))}
.btn-secondary{background:var(--surface);color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--line-strong)}
.btn-secondary:hover{background:var(--surface2)}
.btn-danger{background:var(--danger-solid);color:var(--danger-on)}
.btn-danger:hover{background:color-mix(in oklab,var(--danger-solid) 86%,var(--ink))}
.btn:active{transform:translateY(1px)}
.btn:disabled{opacity:.45;transform:none}
.btn:disabled:hover{background:var(--accent)}
.field{display:flex;flex-direction:column;gap:6px;align-items:flex-start}
.field label{font-size:14px;line-height:20px;font-weight:600}
.field input{width:100%;font:inherit;min-height:44px;padding:0 12px;background:var(--surface);color:var(--ink);border:1.5px solid var(--line-strong)}
.field input::placeholder{color:var(--ink-muted);opacity:1}
.field input[aria-invalid=true]{border-color:var(--danger-solid)}
.field-err{font-size:13px;line-height:18px;color:var(--danger-text);font-weight:500}
.field .btn{margin-top:6px}
.note{font-size:14px;line-height:20px;padding:10px 12px;border-radius:10px}
.note.ok{background:var(--ok-tint);color:var(--ok-ink)}
.note.danger{background:var(--danger-tint);color:var(--danger-ink);display:flex;flex-direction:column;gap:8px;align-items:flex-start}
.note.warn{background:var(--warn-tint);color:var(--warn-ink)}
.note.warn .real{color:var(--warn-ink)}
.empty{padding:28px 20px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px}
.empty-title{font-weight:650;font-size:16px}
.empty-art{max-width:100%;height:auto}
.loading{display:flex;flex-direction:column;gap:8px}
.skel{height:56px;border-radius:12px;background:var(--surface2);border:1px dashed var(--line-strong)}
.skel.short{height:36px;width:70%}
/* palette */
.pal-wrap{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.pal{border:1px solid;border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:12px}
.sw-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.sw{display:flex;flex-direction:column;gap:2px;font-size:12px;line-height:16px;min-width:0}
.sw-chip{height:40px;border-radius:10px;border:1px solid rgb(128 128 128/.35);display:grid;place-items:center;font-weight:700;font-size:15px}
.sw-name{font-weight:600}
.pal-sub{font-size:12px;line-height:16px;font-weight:600}
.sw-stages{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.sw-stage{border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:2px;font-size:11px;line-height:15px;min-width:0}
.sw-stage b{font-size:13px}
.sw-stage code,.sw-pl code{font-size:10.5px;overflow-wrap:anywhere}
.sw-dot{width:12px;height:12px;border-radius:50%;display:inline-block}
.sw-pls{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 12px;font-size:12px;line-height:16px}
.sw-pl{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
/* contrast */
.con{border-radius:16px;padding:0}
.con summary{padding:14px 18px;min-height:44px;font-weight:600}
.table-wrap{overflow-x:auto;padding:0 18px 18px}
table{border-collapse:collapse;width:100%;font-size:13px;line-height:18px}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:middle}
.cs{display:inline-grid;place-items:center;width:30px;height:22px;border-radius:5px;font-weight:700;border:1px solid rgb(128 128 128/.3);margin-right:4px}
/* type and shape */
.ts-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.ts{display:flex;flex-direction:column;gap:4px;padding-top:10px;border-top:1px solid var(--line)}
.radii{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px;font-size:14px;line-height:20px}
.radii li{display:flex;gap:12px;align-items:center}
.rbox{width:44px;height:44px;flex:none;background:var(--surface2);border:2px solid var(--line-strong)}
.plain{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:14px;line-height:20px}
.lift-demo{padding:12px;background:var(--surface2);border-radius:12px}
.demo-drag{box-shadow:var(--shadow-drag);transform:rotate(${d === "b" ? -2 : 0}deg);font-size:14px;font-weight:600${d === "c" ? ";outline:2px solid var(--accent);outline-offset:-1px" : ""}}
footer{border-top:1px solid var(--line);padding:24px 0 40px;font-size:14px;color:var(--ink-muted)}
footer ul{list-style:none;padding:0;margin:8px 0 0;display:flex;flex-wrap:wrap;gap:4px 16px}
footer a{display:inline-flex;min-height:44px;align-items:center}
${DIR_CSS[d]}
@media (max-width: 1024px){
  .kpis{grid-template-columns:1fr 1fr}.kpi.focal{grid-column:1/-1}
  .comp-grid,.ts-grid{grid-template-columns:1fr 1fr}
  .pal-wrap{grid-template-columns:1fr}
}
@media (max-width: 720px){
  .wrap{padding:0 16px}
  .intro{grid-template-columns:1fr;padding-top:28px}
  .display,.t-display,.kpi.focal .kpi-num{font-size:${t.display.mobileSize}px;line-height:${t.display.mobileLine}px}
  .display-sm{font-size:28px;line-height:32px}
  .pipe-wrap,.comp-grid,.ts-grid{grid-template-columns:1fr}
  .board{grid-template-columns:repeat(2,minmax(0,1fr))}
  .app{padding:16px}
  .sw-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .sw-stages{grid-template-columns:repeat(2,minmax(0,1fr))}
  .sw-pls{grid-template-columns:repeat(2,minmax(0,1fr))}
  section{padding:28px 0}
}
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style>
</head>
<body>
<header class="top">
  <div class="wrap">
    <div class="brand"><a class="wordmark" href="#overview">Cadence</a><span class="dir-tag">Direction ${D.letter}: ${D.name}</span></div>
    <nav aria-label="Sections"><ul>
      <li><a href="#pulse">Pulse</a></li><li><a href="#pipeline">Pipeline</a></li><li><a href="#components">Components</a></li>
      <li><a href="#palette">Palette</a></li><li><a href="#contrast">Contrast</a></li><li><a href="#type-shape">Type and shape</a></li>
    </ul></nav>
    <button type="button" class="btn btn-secondary theme-btn" id="theme-btn" aria-pressed="false">Dark mode</button>
  </div>
</header>
<main class="wrap">
<section class="intro" id="overview" aria-labelledby="dir-h">
  <div>
    <h1 class="display" id="dir-h">${D.name}</h1>
    <p>${esc(D.rationale)}</p>
    <p class="read">${esc(D.designRead)}</p>
    <div class="dials"><span class="dial">ENERGY ${D.dials.energy}</span><span class="dial">RHYTHM ${D.dials.rhythm}</span><span class="dial">MOTION ${D.dials.motion}</span></div>
    <p class="others">Compare: ${others.map((o) => `<a href="${o}.html">Direction ${DIRECTIONS[o].letter}, ${DIRECTIONS[o].name}</a>`).join(" or ")}. Summary in <a href="README.md">README.md</a>.</p>
  </div>
  <div class="panel facts">
    <dl>
      <dt>Accent</dt><dd>${D.accentName}: primary action, focus, selection. Nowhere else.</dd>
      <dt>Stage colour</dt><dd>${esc(D.stageApplication)}</dd>
      <dt>Motif</dt><dd>${esc(D.motif.name)}: ${esc(D.motif.what)}</dd>
      <dt>Type</dt><dd>${D.fonts.display.family} for display, ${D.fonts.ui.family} for UI</dd>
      <dt>Shape</dt><dd>${D.radius.map((r) => `${r.key} ${typeof r.v === "number" ? (r.v === 999 ? "pill" : r.v) : r.v}`).join(", ")}</dd>
    </dl>
  </div>
</section>
${pulse(d, D)}
${pipeline(d, D)}
${components(d, D)}
${palette(d, light, dark)}
${contrastSection(d, pl, pd)}
${typeShape(d, D)}
</main>
<footer><div class="wrap">
  <p>Direction ${D.letter} of three for the Cadence revamp. Draft for the owner's pick; nothing here is final.</p>
  <ul><li><a href="tokens-${d}.json">tokens-${d}.json</a></li><li><a href="contrast-${d}.csv">contrast-${d}.csv</a></li><li><a href="README.md">README.md</a></li><li><a href="#overview">Back to top</a></li></ul>
</div></footer>
<script>
(function(){
  var root=document.documentElement, btn=document.getElementById("theme-btn");
  function sync(){var dark=root.getAttribute("data-theme")==="dark";btn.setAttribute("aria-pressed",String(dark));btn.textContent=dark?"Light mode":"Dark mode";}
  btn.addEventListener("click",function(){var n=root.getAttribute("data-theme")==="dark"?"light":"dark";root.setAttribute("data-theme",n);try{localStorage.setItem("cadence-direction-theme",n)}catch(e){}sync();});
  sync();
  var reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
  var GLYPH=${JSON.stringify(Object.fromEntries(STAGES.map((s) => [s, glyph(d, s)])))};
  var LABEL=${JSON.stringify(STAGE_LABEL)};
  function setStage(card,s){card.setAttribute("data-stage",s);var chip=card.querySelector(".chip");chip.setAttribute("data-stage",s);chip.innerHTML=GLYPH[s]+"<span>"+LABEL[s]+"</span>";}
  document.querySelectorAll("[data-retry]").forEach(function(b){
    var card=document.getElementById(b.getAttribute("data-retry")), status=document.getElementById("${d}-pipe-status"), err=card.querySelector(".err"), when=card.querySelector(".when");
    b.addEventListener("click",function(){
      if(card.getAttribute("data-stage")==="failed"){
        setStage(card,"publishing");err.hidden=true;when.textContent="Sending now";b.disabled=true;status.textContent="Publishing to Threads";
        setTimeout(function(){setStage(card,"published");card.classList.add("moment");when.textContent="Live today";b.disabled=false;b.textContent="Reset demo";status.textContent="Published to Threads. It moves to the Published column.";},reduce?0:1800);
      }else{card.classList.remove("moment");setStage(card,"failed");err.hidden=false;when.textContent="Was due Tue 1 Dec";b.textContent="Retry now";status.textContent="Demo reset to Failed.";}
    });
  });
  document.querySelectorAll("[data-say]").forEach(function(b){b.addEventListener("click",function(){document.getElementById("${d}-btn-status").textContent=b.getAttribute("data-say");});});
  document.querySelectorAll("[data-focus]").forEach(function(b){b.addEventListener("click",function(){var el=document.getElementById(b.getAttribute("data-focus"));el.focus();el.placeholder="Your idea's working title";});});
  var form=document.getElementById("${d}-form"), input=document.getElementById("${d}-title"), fe=document.getElementById("${d}-err"), ok=document.getElementById("${d}-ok");
  form.addEventListener("submit",function(e){e.preventDefault();var v=input.value.trim();
    if(!v){fe.hidden=false;ok.hidden=true;input.setAttribute("aria-invalid","true");input.focus();}
    else{fe.hidden=true;input.removeAttribute("aria-invalid");ok.hidden=false;ok.textContent="Saved \\u201c"+v+"\\u201d on this page only.";}});
  document.querySelectorAll("[data-reload]").forEach(function(b){b.addEventListener("click",function(){var banner=document.getElementById("${d}-err-banner");var p=banner.querySelector("p");b.disabled=true;p.textContent="Trying again";setTimeout(function(){p.innerHTML="<strong>Loaded.</strong> The pipeline is back.";b.disabled=false;b.textContent="Show the error again";b.onclick=function(){p.innerHTML="<strong>Couldn't load your pipeline.</strong> Check your connection, then try again.";b.textContent="Try again";b.onclick=null;};},reduce?0:700);});});
})();
</script>
</body>
</html>
`;
}

// ---------- tokens (W3C design tokens format) ----------
function colourTokens(raw, m) {
  const tok = (c, desc) => ({ $type: "color", $value: c.hex, $description: desc ? `${desc} Authored as ${c.oklch}.` : `Authored as ${c.oklch}.` });
  const st = {};
  for (const s of ["ideation", "production", "scheduled", "published", "failed"])
    st[s] = { fill: tok(m.stage[s].fill, "Pastel fill."), ink: tok(m.stage[s].ink, "Text and glyphs on the fill."), mark: tok(m.stage[s].mark, "Icons, dots and motif strokes on surfaces (3:1).") };
  st.publishing = { fill: { $type: "color", $value: "{color.MODE.stage.scheduled.fill}" }, ink: { $type: "color", $value: "{color.MODE.stage.scheduled.ink}" }, mark: { $type: "color", $value: "{color.MODE.stage.scheduled.mark}" }, $description: "Same as scheduled, plus the in-flight animation." };
  return {
    bg: tok(m.bg, "Page background."), surface: tok(m.surface, "Cards, inputs, panels."), surface2: tok(m.surface2, "Columns, app frame, hover."),
    line: tok(m.line, "Decorative 1 px dividers and card edges (not a required boundary)."), lineStrong: tok(m.lineStrong, "Input and secondary button borders (3:1)."),
    ink: tok(m.ink, "Primary text."), inkMuted: tok(m.inkMuted, "Secondary text and placeholders (4.5:1)."),
    accent: tok(m.accent, "Brand accent: primary action fill, selection."), onAccent: tok(m.onAccent, "Label on accent."), accentInk: tok(m.accentInk, "Accent as text: links, selected labels."), focus: tok(m.focus, "Focus ring, 2 px with 2 px offset."),
    stage: st,
    danger: { solid: tok(m.danger.solid), onSolid: tok(m.danger.onSolid), tint: tok(m.danger.tint), ink: tok(m.danger.ink), text: tok(m.danger.text, "Error text on surfaces.") },
    warning: { tint: tok(m.warning.tint), ink: tok(m.warning.ink), mark: tok(m.warning.mark) },
    success: { tint: tok(m.success.tint), ink: tok(m.success.ink), mark: tok(m.success.mark) },
    pillar: Object.fromEntries(m.pillars.map((p, i) => [`${i + 1}-${p.name}`, { mark: tok(p.mark, "Dot."), tint: tok(p.tint, "Tag background, only if a tag is needed."), ink: tok(p.ink, "Text on the tint.") }])),
  };
}

function tokens(d) {
  const D = DIRECTIONS[d];
  const light = resolve(PALETTES[d].light), dark = resolve(PALETTES[d].dark);
  const fix = (o, mode) => JSON.parse(JSON.stringify(o).replace(/\{color\.MODE\./g, `{color.${mode}.`));
  const typo = Object.fromEntries(Object.entries(D.type).map(([k, s]) => [k, {
    $type: "typography",
    $value: { fontFamily: `{font.family.${s.font}}`, fontSize: `${s.size}px`, fontWeight: s.weight, lineHeight: `${s.line}px`, letterSpacing: `${s.tracking}em` },
    $description: s.use + (s.mobileSize ? ` Mobile (< 720 px): ${s.mobileSize}px / ${s.mobileLine}px.` : ""),
  }]));
  const bez = (a) => ({ $type: "cubicBezier", $value: a });
  return {
    $description: `Cadence direction ${D.letter}, ${D.name}. ${D.oneLine} Generated by tools/build.mjs; colour authored in OKLCH, exported as sRGB hex. Modes: color.light and color.dark share the same keys.`,
    color: { light: fix(colourTokens(PALETTES[d].light, light), "light"), dark: fix(colourTokens(PALETTES[d].dark, dark), "dark") },
    font: {
      family: {
        display: { $type: "fontFamily", $value: [D.fonts.display.family, ...D.fonts.display.fallback.split(", ")], $description: `${D.fonts.display.reason} Google Fonts, SIL OFL.` },
        ui: { $type: "fontFamily", $value: [D.fonts.ui.family, ...D.fonts.ui.fallback.split(", ")], $description: `${D.fonts.ui.reason} Google Fonts, SIL OFL.` },
      },
    },
    typography: typo,
    radius: Object.fromEntries(D.radius.map((r) => [r.key, { $type: "dimension", $value: typeof r.v === "number" ? `${r.v}px` : r.v, $description: r.job }])),
    shadow: {
      drag: { $type: "shadow", $value: D.shadows.drag, $description: "Level 1: dragged card only. CSS shorthand; light mode." },
      overlay: { $type: "shadow", $value: D.shadows.overlay, $description: "Level 2: popover, menu, dialog. CSS shorthand; light mode. Dark mode uses black at 0.35 / 0.65." },
    },
    duration: Object.fromEntries(Object.entries(MOTION.duration).map(([k, v]) => [k, { $type: "duration", $value: `${v.v}ms`, $description: v.job }])),
    easing: { standard: bez(MOTION.easing.standard), enter: bez(MOTION.easing.enter), exit: bez(MOTION.easing.exit) },
    size: { target: { $type: "dimension", $value: "44px", $description: "Minimum touch target (UI/UX KB touch_web)." }, focusRing: { $type: "dimension", $value: "2px", $description: "Focus ring width; offset 2px." } },
    $extensions: { "cadence.motif": D.motif, "cadence.stageApplication": D.stageApplication, "cadence.dials": D.dials },
  };
}

// ---------- run ----------
const summary = {};
for (const d of ["a", "b", "c"]) {
  const light = resolve(PALETTES[d].light), dark = resolve(PALETTES[d].dark);
  const pl = pairsFor(light), pd = pairsFor(dark);
  const fails = [...pl, ...pd].filter((p) => p.ratio < p.min);
  if (fails.length) {
    console.error(`Direction ${d}: ${fails.length} pairs below AA. Nothing written.`);
    for (const f of fails) console.error(`  ${f.use}: ${f.fgName} on ${f.bgName} = ${f.ratio.toFixed(2)}`);
    process.exit(1);
  }
  const html = page(d);
  if (html.includes("\u2014")) { console.error(`Direction ${d}: em dash found in page text.`); process.exit(1); }
  writeFileSync(join(OUT, `${d}.html`), html);
  writeFileSync(join(OUT, `tokens-${d}.json`), JSON.stringify(tokens(d), null, 2) + "\n");
  const csv = ["mode,used_for,foreground,foreground_hex,background,background_hex,ratio,required,result"]
    .concat([["light", pl], ["dark", pd]].flatMap(([mode, ps]) => ps.map((p) => [mode, `"${p.use}"`, p.fgName, p.fg, p.bgName, p.bg, p.ratio.toFixed(2), p.min, p.ratio >= p.min ? "pass" : "FAIL"].join(","))));
  writeFileSync(join(OUT, `contrast-${d}.csv`), csv.join("\n") + "\n");
  const lt = (ps, min) => Math.min(...ps.filter((p) => p.min === min).map((p) => p.ratio)).toFixed(2);
  summary[d] = { pairs: pl.length + pd.length, lightText: lt(pl, 4.5), darkText: lt(pd, 4.5), lightUi: lt(pl, 3), darkUi: lt(pd, 3) };
}
console.log(JSON.stringify(summary, null, 1));
