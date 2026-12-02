import { expect, test } from "@playwright/test";
import { account, openHelpMenu, resetOnboarding, signInFresh, tour } from "./helpers";

test.skip(!account("admin"), "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");
test.afterAll(() => resetOnboarding("admin"));

test("tours: auto-start once, skip, no restart on reload, replay, Next/Back/Done recorded in Help", async ({ page }) => {
  resetOnboarding("admin");
  // A controllable clock lets the "does not start again" check run past the
  // auto-start delay without a real sleep.
  await page.clock.install({ time: new Date() });
  await signInFresh(page, "admin");
  const t = tour(page);

  // After a reset, Pulse starts its tour by itself.
  await expect(t.skip).toBeVisible();
  await expect(t.counter("1 of 5")).toBeVisible();
  await expect(page.locator("[data-tour-spotlight]")).toBeVisible();

  // Skip closes it, and a reload does not start it again.
  await t.skip.click();
  await expect(t.dialog).toBeHidden();
  await page.reload();
  await expect(page.locator('[data-tour="pulse.stats"]')).toBeVisible();
  await page.clock.fastForward(5_000);
  await expect(t.dialog).toBeHidden();

  // Help -> Replay starts it; Back only appears after the first step.
  await openHelpMenu(page, "Replay this page's tour");
  await expect(t.counter("1 of 5")).toBeVisible();
  await expect(t.back).toHaveCount(0);
  await t.next.click();
  await expect(t.counter("2 of 5")).toBeVisible();
  await t.back.click();
  await expect(t.counter("1 of 5")).toBeVisible();
  for (const n of [2, 3, 4, 5]) {
    await t.next.click();
    await expect(t.counter(`${n} of 5`)).toBeVisible();
  }
  await expect(t.next).toHaveText("Done");
  await t.next.click();
  await expect(t.dialog).toBeHidden();

  // The Help hub lists Pulse as done.
  await openHelpMenu(page, "Help center");
  await expect(page).toHaveURL(/\/dashboard\/admin\/help$/);
  const pulse = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Pulse", exact: true }) });
  await expect(pulse.getByText("Done", { exact: true })).toBeVisible();
  await expect(pulse.getByRole("button", { name: "Replay the Pulse tour" })).toBeVisible();
});
