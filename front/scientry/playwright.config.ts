import { defineConfig, devices } from "@playwright/test"

/**
 * Playwright config for Phase 11 §12 flows.
 *
 * Requires Node 20.9+ to run against `next dev` / `next start` (Next.js 16).
 * Tests auto-skip when `E2E_BASE_URL` is unset — see `e2e/README.md`.
 */
const baseURL = process.env.E2E_BASE_URL

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 60_000,
  use: {
    baseURL: baseURL || "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // optional: use an already installed Chromium instead of the build Playwright wants
        launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH || undefined },
      },
    },
  ],
})
