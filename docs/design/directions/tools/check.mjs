// Prints failing pairs (or the minimum per direction). Usage: node check.mjs
import { PALETTES } from "./palettes.mjs";
import { resolve, pairsFor } from "./pairs.mjs";
let bad = 0;
for (const [d, modes] of Object.entries(PALETTES)) for (const [mode, p] of Object.entries(modes)) {
  const pairs = pairsFor(resolve(p));
  const fails = pairs.filter((x) => x.ratio < x.min);
  bad += fails.length;
  const minText = Math.min(...pairs.filter((x) => x.min === 4.5).map((x) => x.ratio));
  console.log(`${d}/${mode}: ${pairs.length} pairs, ${fails.length} fail, lowest text ${minText.toFixed(2)}`);
  for (const f of fails) console.log(`   FAIL ${f.use} | ${f.fgName} ${f.fg} on ${f.bgName} ${f.bg} = ${f.ratio.toFixed(2)} < ${f.min}`);
}
process.exit(bad ? 1 : 0);
