import { expect, test, type Page } from "@playwright/test";
import { AUTO_START_WINDOW_MS, account, resetOnboarding, tour } from "./helpers";

test.skip(!account("viewer"), "E2E_VIEWER_EMAIL / E2E_VIEWER_PASSWORD not set");
test.afterAll(() => resetOnboarding("viewer"));

/** Sign the reset viewer in and wait for the welcome dialog. */
async function signInToWelcome(page: Page) {
  await page.goto("/dashboard/admin");
  await page.locator("#auth-email").fill(account("viewer")!.email);
  await page.locator("#auth-password").fill(account("viewer")!.password);
  await page.locator("button[type=submit]").click();
  const welcome = page.getByRole("dialog", { name: /^Welcome to / });
  await expect(welcome).toBeVisible({ timeout: 30_000 });
  return welcome;
}

test("viewer: Later starts no tour; the checklist offers the Pulse and Calendar tours", async ({ page }) => {
  resetOnboarding("viewer");
  const welcome = await signInToWelcome(page);
  const t = tour(page);

  await welcome.getByRole("button", { name: "Later" }).click();
  await expect(welcome).toBeHidden();
  // Past the auto-start delay: still no tour on this page view.
  await page.waitForTimeout(AUTO_START_WINDOW_MS);
  await expect(t.skip).toHaveCount(0);

  // A viewer in a workspace full of content still has personal steps to do.
  const card = page.getByRole("region", { name: "Getting started" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("progressbar", { name: "Getting started progress" })).toHaveAttribute(
    "aria-valuetext",
    "0 of 2 done",
  );
  await expect(card.getByText("Take the Pulse tour")).toBeVisible();
  const calendarStep = card.getByRole("listitem").filter({ hasText: "Take the Calendar tour" });
  await expect(calendarStep).toBeVisible();
  await expect(page.getByText("You're all set")).toHaveCount(0);

  // The step's CTA goes to the Calendar and starts its tour there.
  await calendarStep.getByRole("button", { name: "Start tour" }).click();
  await expect(page).toHaveURL(/\/dashboard\/admin\/calendar$/);
  await expect(t.skip).toBeVisible();
  await expect(t.counter(/^1 of [1-9]$/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(t.dialog).toBeHidden();
});

test("viewer: welcome dialog once, no setup wizard, Take the tour starts the Pulse tour once", async ({ page }) => {
  resetOnboarding("viewer");
  const welcome = await signInToWelcome(page);
  await expect(welcome.getByText("You joined as")).toBeVisible();
  await expect(welcome.getByText("What you can do")).toBeVisible();

  // Never the owner's setup wizard, and no tour on top of the dialog.
  await expect(page.getByText("Let's set up your workspace")).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute("data-onboarding-overlay", "open");
  const t = tour(page);
  await expect(t.skip).toHaveCount(0);

  await welcome.getByRole("button", { name: "Take the tour" }).click();
  await expect(welcome).toBeHidden();
  await expect(t.skip).toBeVisible();
  // A viewer has no Copilot tile, so that step is dropped.
  await expect(t.counter(/^1 of [1-9]$/)).toBeVisible();
  await expect(page.getByText("Your week at a glance")).toBeVisible();

  // Exactly one tour: moving on is not undone by a second start a moment later.
  await t.next.click();
  await expect(t.counter(/^2 of [1-9]$/)).toBeVisible();
  await page.waitForTimeout(AUTO_START_WINDOW_MS);
  await expect(t.counter(/^2 of [1-9]$/)).toBeVisible();
  await expect(t.dialog).toHaveCount(1);

  // Esc ends the tour; the welcome does not come back after a reload.
  await page.keyboard.press("Escape");
  await expect(t.dialog).toBeHidden();
  await page.reload();
  await expect(page.locator('[data-tour="pulse.stats"]')).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Let's set up your workspace")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-onboarding-overlay", "open");
});
