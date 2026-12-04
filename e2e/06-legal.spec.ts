import { expect, test } from "@playwright/test";

// Public pages: no QA account needed.
const PAGES = [
  { path: "/privacy", en: "Privacy Policy", id: "Kebijakan Privasi", enSection: "Google API Services User Data Policy (Limited Use)", idSection: "Kebijakan Data Pengguna Layanan API Google (Limited Use)" },
  { path: "/terms", en: "Terms of Use", id: "Ketentuan Penggunaan", enSection: "Governing law", idSection: "Hukum yang berlaku" },
] as const;

for (const p of PAGES) {
  test(`${p.path} renders in English and Indonesian`, async ({ page }) => {
    await page.goto(p.path);
    await expect(page.getByRole("heading", { level: 1, name: p.en })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: p.enSection })).toBeVisible();
    await expect(page.getByText("Last updated: 4 December 2026")).toBeVisible();

    await page.getByRole("button", { name: /Bahasa Indonesia/ }).first().click();
    await expect(page.locator("html")).toHaveAttribute("lang", "id");
    await expect(page.getByRole("heading", { level: 1, name: p.id })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: p.idSection })).toBeVisible();
    await expect(page.getByText("Terakhir diperbarui: 4 Desember 2026")).toBeVisible();
  });
}

test("footer links reach both pages", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  await footer.getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();
  await page.locator("footer").getByRole("link", { name: "Terms" }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole("heading", { level: 1, name: "Terms of Use" })).toBeVisible();
});

test("login links reach both pages", async ({ page }) => {
  await page.goto("/login");
  const legal = page.getByRole("navigation", { name: "Legal" });
  await expect(legal).toBeVisible();
  await legal.getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await page.goBack();
  await page.getByRole("navigation", { name: "Legal" }).getByRole("link", { name: "Terms" }).click();
  await expect(page).toHaveURL(/\/terms$/);
});
