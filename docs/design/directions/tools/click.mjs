// Click-through of every interactive element on each direction page (antislop R-35 evidence).
// Same Playwright setup as shoot.mjs.
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const log = [];
const check = (d, name, ok) => log.push(`${d.toUpperCase()} ${ok ? "PASS" : "FAIL"} ${name}`);
for (const d of ["a", "b", "c"]) {
  for (const reduced of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: reduced ? "reduce" : "no-preference" });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
    await page.goto(pathToFileURL(join(DIR, `${d}.html`)).href + "?theme=light", { waitUntil: "networkidle" });
    const tag = reduced ? " (reduced motion)" : "";
    if (!reduced) {
      // theme toggle
      await page.click("#theme-btn");
      check(d, "theme toggle -> dark, aria-pressed=true", (await page.getAttribute("html", "data-theme")) === "dark" && (await page.getAttribute("#theme-btn", "aria-pressed")) === "true");
      await page.click("#theme-btn");
      check(d, "theme toggle -> back to light", (await page.getAttribute("html", "data-theme")) === "light");
      // nav anchors
      for (const href of await page.$$eval("nav a", (as) => as.map((a) => a.getAttribute("href")))) {
        check(d, `nav ${href} -> target exists`, (await page.$(href)) !== null);
      }
      for (const href of await page.$$eval("footer a, .others a", (as) => as.map((a) => a.getAttribute("href")))) {
        const ok = href.startsWith("#") ? (await page.$(href)) !== null : true;
        check(d, `footer/compare link ${href} -> ${href.startsWith("#") ? "anchor exists" : "relative file"}`, ok);
      }
      // buttons with feedback
      await page.click(".btn-primary[data-say]");
      check(d, "Schedule post -> status message", ((await page.textContent(`#${d}-btn-status`)) || "").includes("nothing was scheduled"));
      await page.click(".btn-secondary[data-say]");
      check(d, "Save as draft -> status message", ((await page.textContent(`#${d}-btn-status`)) || "").includes("draft"));
      check(d, "disabled Schedule post is disabled", await page.isDisabled(".btn-primary:not([data-say]):not([data-focus])"));
      // form
      await page.click(`#${d}-form button[type=submit]`);
      check(d, "empty form -> error shown, aria-invalid", (await page.isVisible(`#${d}-err`)) && (await page.getAttribute(`#${d}-title`, "aria-invalid")) === "true");
      await page.fill(`#${d}-title`, "Hook formula post");
      await page.click(`#${d}-form button[type=submit]`);
      check(d, "filled form -> success note", (await page.isVisible(`#${d}-ok`)) && !(await page.isVisible(`#${d}-err`)));
      // empty state action
      await page.click("[data-focus]");
      check(d, "Add an idea -> focuses Post title", (await page.evaluate(() => document.activeElement.id)) === `${d}-title`);
      // error retry
      await page.click("[data-reload]");
      await page.waitForTimeout(900);
      check(d, "Try again -> loaded message", ((await page.textContent(`#${d}-err-banner p`)) || "").includes("Loaded"));
      // keyboard: tab to first control and check visible focus outline
      await page.goto(pathToFileURL(join(DIR, `${d}.html`)).href + "?theme=dark", { waitUntil: "networkidle" });
      await page.keyboard.press("Tab");
      const fo = await page.evaluate(() => { const el = document.activeElement; const s = getComputedStyle(el); return { tag: el.tagName, w: s.outlineWidth, st: s.outlineStyle }; });
      check(d, `Tab -> ${fo.tag} with ${fo.w} ${fo.st} focus outline`, fo.st === "solid" && fo.w === "2px");
      await page.focus("[data-retry]");
      await page.keyboard.press("Enter");
      check(d, "Retry via Enter key -> Publishing", (await page.getAttribute(`#${d}-c3`, "data-stage")) === "publishing");
      await page.waitForTimeout(2000);
      check(d, "after flight -> Published + moment class", (await page.getAttribute(`#${d}-c3`, "data-stage")) === "published" && (await page.getAttribute(`#${d}-c3`, "class")).includes("moment"));
      await page.click("[data-retry]");
      check(d, "Reset demo -> Failed again", (await page.getAttribute(`#${d}-c3`, "data-stage")) === "failed");
      await page.click("details.con summary");
      check(d, "Show all pairs -> table visible", await page.isVisible("details.con table"));
      const cursors = await page.$$eval("a[href], button:not(:disabled), summary, label[for]", (els) => els.filter((e) => getComputedStyle(e).cursor !== "pointer").length);
      check(d, "every enabled control has cursor:pointer", cursors === 0);
      const small = await page.$$eval("button, nav a, footer a", (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44; }).map((e) => e.textContent.trim()));
      check(d, `all buttons and nav links >= 44 px tall${small.length ? " (" + small.join(", ") + ")" : ""}`, small.length === 0);
    } else {
      await page.click("[data-retry]");
      await page.waitForTimeout(50);
      check(d, "Retry" + tag + " -> Published immediately", (await page.getAttribute(`#${d}-c3`, "data-stage")) === "published");
      const anim = await page.$$eval("*", (els) => els.filter((e) => getComputedStyle(e).animationName !== "none").length);
      check(d, "no running animations" + tag, anim === 0);
    }
    check(d, "no console errors" + tag, errs.length === 0);
    await ctx.close();
  }
}
await browser.close();
console.log(log.join("\n"));
process.exit(log.some((l) => l.includes(" FAIL ")) ? 1 : 0);
