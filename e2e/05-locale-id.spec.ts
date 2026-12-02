import { expect, test } from "@playwright/test";
import { account, openHelpMenu, resetOnboarding, signInFresh, switchLanguage, tour } from "./helpers";

test.skip(!account("admin"), "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");
test.afterAll(() => resetOnboarding("admin"));

test("Indonesian: Help hub, an article and the tour render in id, then back to en", async ({ page }) => {
  resetOnboarding("admin");
  await signInFresh(page, "admin");
  const t = tour(page);

  // Close the automatic English tour first.
  await t.skip.click();
  await expect(t.dialog).toBeHidden();

  try {
    await switchLanguage(page, "Bahasa Indonesia");
    await expect(page.locator("html")).toHaveAttribute("lang", "id");

    // Help hub.
    await openHelpMenu(page, "Pusat bantuan");
    await expect(page.getByRole("heading", { level: 1, name: "Bantuan & tutorial" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tur terpandu" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Artikel panduan" })).toBeVisible();

    // An article.
    await page.getByRole("link", { name: /Mulai pakai Cadence/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Mulai pakai Cadence" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Bantuan & tutorial" })).toBeVisible();

    // The tour copy.
    await page.getByRole("link", { name: "Bantuan & tutorial" }).click();
    await page.getByRole("button", { name: "Mulai tur Pulse" }).or(page.getByRole("button", { name: "Putar ulang tur Pulse" })).click();
    await expect(t.skip).toHaveText("Lewati tur");
    await expect(t.counter("1 dari 5")).toBeVisible();
    await expect(t.dialog.getByRole("heading", { name: "Ringkasan minggumu" })).toBeVisible();
    await expect(t.next).toHaveText("Lanjut");
    await t.skip.click();
    await expect(t.dialog).toBeHidden();
  } finally {
    // Always leave the cookie on English, even if an assertion above failed.
    await switchLanguage(page, "English");
  }

  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await openHelpMenu(page, "Help center");
  await expect(page.getByRole("heading", { level: 1, name: "Help & tutorials" })).toBeVisible();
});
