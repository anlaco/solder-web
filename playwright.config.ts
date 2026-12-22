import { defineConfig, devices } from "@playwright/test";

/** A screen where the two windows of a new OVI open at their full size. */
const viewport = { width: 1600, height: 950 };

export default defineConfig({
  testDir: "test/browser",
  forbidOnly: true,
  fullyParallel: true,
  // Each page has several frames and a worker: more at once would only slow each other down.
  workers: 2,
  timeout: 40_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport } },
    { name: "firefox", use: { ...devices["Desktop Firefox"], viewport } },
  ],
});
