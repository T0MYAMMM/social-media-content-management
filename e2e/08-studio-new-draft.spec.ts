import { expect, test } from "@playwright/test";
import { account, resetOnboarding, signInFresh, tour } from "./helpers";

test.skip(!account("admin"), "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");
test.afterAll(() => resetOnboarding("admin"));

// Leaves its two drafts behind: run it against a local deployment only.
test("studio: New opens the draft it creates, not an existing one", async ({ page }) => {
  resetOnboarding("admin");
  await signInFresh(page, "admin");
  await tour(page).skip.click();
  await page.goto("/dashboard/admin/studio");
  const title = page.locator("#studio-title");
  const rail = page.locator('[data-tour="studio.drafts"]');
  const create = page.locator('[data-tour="studio.new"]');
  // Newest first, after the New button: a draft that was just created is on top.
  const newest = rail.getByRole("button").nth(1);
  await expect(create).toBeVisible();
  // The Studio tour can start by itself on the first visit; close it.
  const { skip } = tour(page);
  await skip.click({ timeout: 5_000 }).catch(() => {});

  const first = `E2E first ${Date.now()}`;
  await create.click();
  await expect(title).toHaveValue("Untitled draft");
  await title.fill(first);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(newest).toContainText(first);

  // The top draft now has its own title, so opening it instead of the new one shows.
  await create.click();
  await expect(title).toHaveValue("Untitled draft");
  await expect(page.locator("#studio-caption")).toHaveValue("");
  await expect(newest).toContainText("Untitled draft");
  await page.waitForTimeout(1_500); // the open draft must not change once the list updates
  await expect(title).toHaveValue("Untitled draft");
  await expect(rail.getByText(first)).toBeVisible();
});
