import { execFileSync } from "node:child_process";
import { expect, type Locator, type Page } from "@playwright/test";

export type Role = "admin" | "editor" | "viewer";

const ENV_PREFIX: Record<Role, string> = { admin: "E2E_ADMIN", editor: "E2E_EDITOR", viewer: "E2E_VIEWER" };

export type Account = { email: string; password: string };

/** QA account for `role`, read from the environment (see e2e/README.md). Null when not configured. */
export function account(role: Role): Account | null {
  const email = process.env[`${ENV_PREFIX[role]}_EMAIL`];
  const password = process.env[`${ENV_PREFIX[role]}_PASSWORD`];
  return email && password ? { email, password } : null;
}

export function requireAccount(role: Role): Account {
  const found = account(role);
  if (!found) throw new Error(`Set ${ENV_PREFIX[role]}_EMAIL and ${ENV_PREFIX[role]}_PASSWORD (see e2e/README.md).`);
  return found;
}

/**
 * Forget a QA account's onboarding state (welcome, checklist, tours, articles)
 * through the internal, QA-domain-only convex/e2eSupport.ts mutation.
 */
export function resetOnboarding(role: Role) {
  const { email } = requireAccount(role);
  execFileSync("npx", ["convex", "run", "e2eSupport:resetOnboarding", JSON.stringify({ email })], {
    cwd: process.cwd(),
    stdio: "pipe",
  });
}

/** Sign in through the form and wait for Pulse to render. */
export async function signIn(page: Page, role: Role) {
  const { email, password } = requireAccount(role);
  await page.goto("/dashboard/admin");
  await page.locator("#auth-email").fill(email);
  await page.locator("#auth-password").fill(password);
  await page.locator("button[type=submit]").click();
  await expect(page.locator('[data-tour="pulse.stats"]')).toBeVisible({ timeout: 30_000 });
}

/** Longer than the tour engine's auto-start delay plus a poll, so a tour that was going to start has. */
export const AUTO_START_WINDOW_MS = 2_500;

/**
 * Sign in a freshly reset account and land on Pulse with its tour running.
 * A non-owner member sees the welcome dialog first; "Later" closes it without
 * starting a tour (checked here), and the tour then starts by itself on the
 * next page view (a reload).
 */
export async function signInFresh(page: Page, role: Role) {
  await signIn(page, role);
  const welcome = page.getByRole("dialog", { name: /^Welcome to / });
  const { skip } = tour(page);
  await expect(welcome.or(skip)).toBeVisible();
  if (await welcome.isVisible()) {
    await welcome.getByRole("button", { name: "Later" }).click();
    await expect(welcome).toBeHidden();
    await page.waitForTimeout(AUTO_START_WINDOW_MS);
    await expect(skip).toHaveCount(0);
    await page.reload();
  }
  await expect(skip).toBeVisible();
}

/** Locators for the tour on screen (desktop popover or mobile sheet). */
export function tour(page: Page) {
  const dialog = page.getByRole("dialog").filter({ has: page.getByRole("button", { name: /^(Skip tour|Lewati tur)$/ }) });
  return {
    dialog,
    skip: page.getByRole("button", { name: /^(Skip tour|Lewati tur)$/ }),
    next: dialog.getByRole("button", { name: /^(Next|Lanjut|Done|Selesai)$/ }),
    back: dialog.getByRole("button", { name: /^(Back|Kembali)$/ }),
    counter: (text: string | RegExp): Locator => dialog.getByText(text, { exact: typeof text === "string" }),
    spotlight: page.locator("[data-tour-spotlight]"),
  };
}

/** Top-bar Help ("?") menu item. */
export async function openHelpMenu(page: Page, item: string | RegExp) {
  await page.getByRole("button", { name: /^(Help|Bantuan)$/ }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

/** Open the sidebar user menu and pick a language by its own name. */
export async function switchLanguage(page: Page, name: "English" | "Bahasa Indonesia") {
  // Click the chevron end: the Next dev-tools badge floats over the avatar end of this button.
  await page.getByRole("button", { name: /^(Account menu|Menu akun)$/ }).click({ position: { x: 195, y: 16 } });
  await page.getByRole("menuitemradio", { name }).click();
}
