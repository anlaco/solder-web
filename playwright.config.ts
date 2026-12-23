import { defineConfig, devices } from "@playwright/test";

/** A screen where the two windows of a new OVI open at their full size. */
const viewport = { width: 1600, height: 950 };

const PHONE = "phone.spec.ts";

export default defineConfig({
  testDir: "test/browser",
  forbidOnly: true,
  fullyParallel: true,
  // Each page has several frames and a worker: more at once would only slow each other down.
  workers: 2,
  timeout: 40_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  // Only its own tests keep the site offline: every other one would download it whole.
  use: { serviceWorkers: "block" },
  projects: [
    { name: "chromium", testIgnore: PHONE, use: { ...devices["Desktop Chrome"], viewport } },
    { name: "firefox", testIgnore: PHONE, use: { ...devices["Desktop Firefox"], viewport } },
    // Fingers are sent through Chromium's own protocol: Playwright has no drags by touch.
    { name: "phone", testMatch: PHONE, use: { ...devices["Pixel 7"] } },
  ],
});
