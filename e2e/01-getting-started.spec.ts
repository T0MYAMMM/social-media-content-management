import { expect, test } from "@playwright/test";
import { account, openHelpMenu, resetOnboarding, signInFresh, tour } from "./helpers";

test.skip(!account("admin"), "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");
test.afterAll(() => resetOnboarding("admin"));

test("admin: getting-started card shows steps and progress, CTA navigates, dismiss and Help bring it back", async ({ page }) => {
  resetOnboarding("admin");
  await signInFresh(page, "admin");

  // A reset account also gets the Pulse tour; close it so it does not cover the card.
  await tour(page).skip.click();
  await expect(tour(page).dialog).toBeHidden();

  const card = page.getByRole("region", { name: "Getting started" });
  await expect(card).toBeVisible();

  // Progress: a bar with "n of total" and one row per admin step.
  const bar = card.getByRole("progressbar", { name: "Getting started progress" });
  await expect(bar).toHaveAttribute("aria-valuemax", "7");
  await expect(bar).toHaveAttribute("aria-valuetext", /^\d of 7 done$/);
  await expect(card.getByRole("listitem")).toHaveCount(7);
  await expect(card.getByText("Connect an account")).toBeVisible();

  // The CTA of an open step is a link to the step's page.
  const cta = card.getByRole("link", { name: "Connect", exact: true });
  await expect(cta).toHaveAttribute("href", "/dashboard/admin/account/social");
  await cta.click();
  await expect(page).toHaveURL(/\/dashboard\/admin\/account\/social$/);

  // Back on Pulse: hide the card (stored per member).
  await page.goto("/dashboard/admin");
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Hide the checklist" }).click();
  await expect(card).toBeHidden();
  await page.reload();
  await expect(page.locator('[data-tour="pulse.stats"]')).toBeVisible();
  await expect(card).toBeHidden();

  // Help -> Getting started reopens it and returns to Pulse.
  await openHelpMenu(page, "Getting started");
  await expect(page).toHaveURL(/\/dashboard\/admin\/help#getting-started$/);
  await page.getByRole("button", { name: "Show the checklist on Pulse" }).click();
  await expect(page).toHaveURL(/\/dashboard\/admin$/);
  await expect(card).toBeVisible();
});
