// Screenshots each direction page from a file:// URL: 1440 light, 1440 dark, 390 light (full page).
// Needs Playwright: run from a folder where `playwright` is installed, e.g.
//   NODE_PATH=<dir>/node_modules node docs/design/directions/tools/shoot.mjs
// Set CHROMIUM_PATH to use an already-downloaded Chromium/headless shell.
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const only = process.argv.slice(2);
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const errors = [];
for (const d of only.length ? only : ["a", "b", "c"]) {
  for (const [w, h, theme] of [[1440, 900, "light"], [1440, 900, "dark"], [390, 844, "light"]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    page.on("console", (m) => m.type() === "error" && errors.push(`${d} ${w} ${theme}: ${m.text()}`));
    page.on("pageerror", (e) => errors.push(`${d} ${w} ${theme}: ${e.message}`));
    await page.goto(pathToFileURL(join(DIR, `${d}.html`)).href + `?theme=${theme}`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) errors.push(`${d} ${w} ${theme}: horizontal overflow ${overflow}px`);
    await page.screenshot({ path: join(DIR, `${d}-${w}-${theme}.png`), fullPage: true });
    await page.close();
  }
}
await browser.close();
console.log(errors.length ? errors.join("\n") : "no console errors, no horizontal overflow");
