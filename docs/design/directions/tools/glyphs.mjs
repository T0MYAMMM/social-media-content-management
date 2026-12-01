// Inline SVG for each direction's motif: stage glyphs, the Pulse week strip and the empty-state art.
// Glyphs use currentColor so they take the stage ink on a chip and the stage mark elsewhere.

const svg = (body, size = 16, label) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} focusable="false">${body}</svg>`;

const ALERT = `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="16.6" r="1.4" fill="currentColor"/>`;

// A: Beat line. Dot position on the wave = stage.
const WAVE = "M3 12 Q6 6 9 12 T15 12 T21 12";
const A = {
  ideation: `<path class="wave" d="${WAVE}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".55"/><circle cx="3.2" cy="12" r="3" fill="currentColor"/>`,
  production: `<path class="wave" d="${WAVE}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".55"/><circle cx="9" cy="12" r="3" fill="currentColor"/>`,
  scheduled: `<path class="wave" d="${WAVE}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".55"/><circle cx="15" cy="12" r="3" fill="currentColor"/>`,
  publishing: `<path class="wave" d="${WAVE}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".55"/><circle class="travel" cx="18" cy="9" r="3" fill="currentColor"/>`,
  published: `<path class="wave draw" d="${WAVE}" pathLength="1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="20.6" cy="12" r="3.2" fill="currentColor"/>`,
  failed: ALERT,
};

// B: Seed to bloom. The shape is the stage.
const STEM = `<path d="M12 22v-8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`;
const BUD = `<path d="M12 3c3.6 3 5 6 5 8.6a5 5 0 0 1-10 0C7 9 8.4 6 12 3Z" fill="currentColor"/>`;
const B = {
  ideation: `<ellipse cx="12" cy="13" rx="4.6" ry="6.2" transform="rotate(-24 12 13)" fill="currentColor"/>`,
  production: `<path d="M12 22V11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 14c-4 0-6.4-2.6-6.4-6.2C9.4 7.8 12 10 12 14Z" fill="currentColor"/><path d="M12 11.5c3.8 0 6.4-2.6 6.4-6.4C14.6 5.1 12 7.6 12 11.5Z" fill="currentColor"/>`,
  scheduled: `${STEM}${BUD}`,
  publishing: `${STEM}<g class="open">${BUD}<path d="M7.4 11.2C4.6 10.4 3.4 8 3.6 5.6 6.2 6 7.8 8 7.4 11.2Z" fill="currentColor"/><path d="M16.6 11.2c2.8-.8 4-3.2 3.8-5.6-2.6.4-4.2 2.4-3.8 5.6Z" fill="currentColor"/></g>`,
  published: `<g class="petals">${[0, 72, 144, 216, 288].map((r) => `<ellipse cx="12" cy="6.4" rx="3.3" ry="4.4" transform="rotate(${r} 12 12)" fill="none" stroke="currentColor" stroke-width="1.9"/>`).join("")}</g><circle cx="12" cy="12" r="2.8" fill="currentColor"/>`,
  failed: ALERT,
};

// C: Rising meter. Filled bars = stage (1..4).
const bars = (n, cls = "") =>
  [0, 1, 2, 3]
    .map((i) => {
      const h = 6 + i * 4.5, x = 2.5 + i * 5.2, y = 21.5 - h;
      const filled = i < n;
      const c = i === 3 && cls ? ` class="${cls}"` : filled ? ` class="bar on"` : ` class="bar"`;
      return filled || (i === 3 && cls)
        ? `<rect${c} x="${x}" y="${y}" width="3.8" height="${h}" rx="1.2" fill="currentColor"/>`
        : `<rect${c} x="${x + 0.6}" y="${y + 0.6}" width="2.6" height="${h - 1.2}" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2"/>`;
    })
    .join("");
const C = {
  ideation: bars(1),
  production: bars(2),
  scheduled: bars(3),
  publishing: bars(3, "bar flight"),
  published: bars(4).replace(/class="bar on"/g, 'class="bar on rise"'),
  failed: ALERT,
};

const SETS = { a: A, b: B, c: C };

/** Stage glyph for direction d. */
export const glyph = (d, stage, size = 16) => svg(SETS[d][stage], size);

// --- Pulse week strip (Mon..Sun, posts on Wed/Thu/Fri from the seed's scheduled offsets) ---
const POSTED = [false, false, true, true, true, false, false];
const cx = (i) => 50 + i * 100;

export function weekArt(d) {
  const label = "Scheduled posts this week: Wednesday 2, Thursday 3 and Friday 4 December";
  let body = "";
  if (d === "a") {
    let p = "M0 70";
    POSTED.forEach((on, i) => {
      const x = cx(i);
      p += on ? ` C${x - 28} 70 ${x - 22} 20 ${x} 20 C${x + 22} 20 ${x + 28} 70 ${x + 50} 70` : ` L${x + 50} 70`;
    });
    body = `<path class="week-line" d="${p}" fill="none" stroke="var(--st-scheduled-mark)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
      POSTED.map((on, i) => (on ? `<circle cx="${cx(i)}" cy="20" r="10" fill="var(--st-scheduled-mark)" stroke="var(--surface)" stroke-width="5"/>` : "")).join("");
  } else if (d === "b") {
    body = `<path d="M20 74H680" stroke="var(--line-strong)" stroke-width="3" stroke-linecap="round"/>` +
      POSTED.map((on, i) => {
        const x = cx(i);
        if (!on) return `<circle cx="${x}" cy="74" r="5" fill="var(--line-strong)"/>`;
        return `<g transform="translate(${x - 36} -6) scale(3)"><path d="M12 26.6V20" stroke="var(--st-scheduled-mark)" stroke-width="1.6" stroke-linecap="round"/><path d="M12 20c-3.4 0-5-2-5-4.6 2.8 0 5 1.6 5 4.6Z" fill="var(--st-scheduled-mark)"/><path d="M12 3c3.6 3 5 6 5 8.6a5 5 0 0 1-10 0C7 9 8.4 6 12 3Z" fill="var(--st-scheduled-fill)" stroke="var(--st-scheduled-mark)" stroke-width="1.2"/></g>`;
      }).join("");
  } else {
    body = POSTED.map((on, i) => {
      const x = cx(i) - 24;
      return on
        ? `<rect class="day-bar" x="${x}" y="12" width="48" height="66" rx="6" fill="var(--st-scheduled-mark)"/>`
        : `<rect x="${x}" y="70" width="48" height="8" rx="3" fill="var(--line)"/>`;
    }).join("");
  }
  return `<svg class="week-art" viewBox="0 0 700 84" width="700" height="84" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${label}">${body}</svg>`;
}

// --- Empty-state art ---
export function emptyArt(d) {
  if (d === "a")
    return `<svg class="empty-art" viewBox="0 0 240 80" width="240" height="80" aria-hidden="true" focusable="false"><path d="M16 52H112 Q128 20 144 52 T176 52 T208 52" fill="none" stroke="var(--line-strong)" stroke-width="3.5" stroke-linecap="round"/><circle cx="18" cy="52" r="9" fill="var(--st-ideation-mark)"/></svg>`;
  if (d === "b")
    return `<div class="empty-shape" aria-hidden="true"><svg viewBox="0 0 24 24" width="64" height="64" focusable="false">${B.ideation}</svg></div>`;
  return `<svg class="empty-art" viewBox="0 0 120 80" width="120" height="80" aria-hidden="true" focusable="false">${[0, 1, 2, 3]
    .map((i) => {
      const h = 22 + i * 16;
      return `<rect x="${8 + i * 28}" y="${76 - h}" width="20" height="${h}" rx="4" fill="none" stroke="var(--line-strong)" stroke-width="2.5" ${i === 0 ? 'stroke-dasharray="5 4"' : ""}/>`;
    })
    .join("")}</svg>`;
}
