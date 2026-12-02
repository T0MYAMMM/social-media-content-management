import { expect, test } from "@playwright/test";
import { account, resetOnboarding, signInFresh, tour } from "./helpers";

test.skip(!account("admin"), "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");
test.use({ viewport: { width: 390, height: 844 } });
test.afterAll(() => resetOnboarding("admin"));

test("mobile 390x844: the tour is a bottom sheet without sidebar-anchored steps", async ({ page }) => {
  resetOnboarding("admin");
  await signInFresh(page, "admin");
  const t = tour(page);

  await expect(t.skip).toBeVisible();
  // The Pulse tour has 5 steps on desktop; the sidebar one is dropped on a phone.
  await expect(t.counter("1 of 4")).toBeVisible();
  await expect(t.spotlight).toHaveCount(0);

  const box = await t.dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeLessThanOrEqual(1);
  expect(box!.width).toBeGreaterThanOrEqual(389);
  expect(box!.y + box!.height).toBeGreaterThanOrEqual(843);
  expect(box!.y).toBeGreaterThan(844 / 3);

  // Walk every step: none points at the sidebar's Ideation item.
  for (const n of [2, 3, 4]) {
    await t.next.click();
    await expect(t.counter(`${n} of 4`)).toBeVisible();
    await expect(t.spotlight).toHaveCount(0);
  }
  await expect(page.getByText("Start with an idea")).toHaveCount(0);
  await expect(t.next).toHaveText("Done");
  await t.next.click();
  await expect(t.dialog).toBeHidden();
});
