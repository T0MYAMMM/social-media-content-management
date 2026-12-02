import { defineConfig, devices } from "@playwright/test";

// Local smoke tests (see e2e/README.md). The dev servers (Next + Convex) must
// already be running: there is deliberately no webServer block.
export default defineConfig({
  testDir: "./e2e",
  // The flows share three QA accounts, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3200",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
