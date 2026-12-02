import { expect, test } from "@playwright/test";
import { account, resetOnboarding, tour } from "./helpers";

test.skip(!account("viewer"), "E2E_VIEWER_EMAIL / E2E_VIEWER_PASSWORD not set");
test.afterAll(() => resetOnboarding("viewer"));

test("viewer: welcome dialog once, no setup wizard, Take the tour starts the Pulse tour", async ({ page }) => {
  resetOnboarding("viewer");
  await page.goto("/dashboard/admin");
  await page.locator("#auth-email").fill(account("viewer")!.email);
  await page.locator("#auth-password").fill(account("viewer")!.password);
  await page.locator("button[type=submit]").click();

  const welcome = page.getByRole("dialog", { name: /^Welcome to / });
  await expect(welcome).toBeVisible({ timeout: 30_000 });
  await expect(welcome.getByText("You joined as")).toBeVisible();
  await expect(welcome.getByText("What you can do")).toBeVisible();

  // Never the owner's setup wizard, and no tour on top of the dialog.
  await expect(page.getByText("Let's set up your workspace")).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute("data-onboarding-overlay", "open");
  await expect(tour(page).skip).toHaveCount(0);

  await welcome.getByRole("button", { name: "Take the tour" }).click();
  await expect(welcome).toBeHidden();
  await expect(tour(page).skip).toBeVisible();
  // A viewer has no Copilot tile, so that step is dropped.
  await expect(tour(page).counter(/^1 of [1-9]$/)).toBeVisible();
  await expect(page.getByText("Your week at a glance")).toBeVisible();

  // Esc ends the tour; the welcome does not come back after a reload.
  await page.keyboard.press("Escape");
  await expect(tour(page).dialog).toBeHidden();
  await page.reload();
  await expect(page.locator('[data-tour="pulse.stats"]')).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Let's set up your workspace")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-onboarding-overlay", "open");
});
