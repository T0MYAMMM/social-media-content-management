import { expect, test } from "@playwright/test";
import { account, signIn } from "./helpers";

// The Google Photos source in the Gallery's image picker and on Integrations.
// Works on any deployment: without the Google keys the tab says it is not set
// up; with them it offers Connect, or the picker once the member is connected.
// Nothing here leaves the app (no click on Connect or Choose).

test.skip(!account("admin"), "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");

test("Gallery: the Google Photos tab shows its setup, connect or pick state", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/dashboard/admin/gallery");
  await page.getByRole("button", { name: "Add media" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Choose image" });
  await dialog.getByRole("button", { name: "Google Photos" }).click();

  const unavailable = dialog.getByText("Google Photos isn't set up");
  const connect = dialog.getByRole("button", { name: "Connect", exact: true });
  const choose = dialog.getByRole("button", { name: "Choose in Google Photos" });
  await expect(unavailable.or(connect).or(choose)).toBeVisible();

  if (await connect.isVisible()) {
    await expect(dialog.getByText("Connect Google Photos")).toBeVisible();
  } else if (await choose.isVisible()) {
    await expect(dialog.getByText("Copy photos from Google Photos")).toBeVisible();
  } else {
    await expect(dialog.getByText("An admin adds the Google Photos keys in Integrations.")).toBeVisible();
  }
  // The old category search is gone.
  await expect(dialog.getByPlaceholder("Search Google Photos…")).toHaveCount(0);
});

test("Integrations: the Google Photos card shows the member's own connection", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/dashboard/admin/admin-panel/integrations");
  const card = page.getByRole("region", { name: "Google Photos" });
  const status = card.getByText(/^(Connected since .+|Your Google account isn't connected\.)$/);
  await expect(status).toBeVisible();

  if ((await status.textContent())?.startsWith("Connected since")) {
    await expect(card.getByRole("button", { name: "Reconnect" })).toBeVisible();
    await card.getByRole("button", { name: "Disconnect" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Disconnect Google Photos?" });
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
  } else {
    await expect(card.getByRole("button", { name: "Connect", exact: true })).toBeVisible();
  }
});
