import { defineConfig, devices } from "@playwright/test";

// The test server's port. Set AUI_E2E_PORT to run two worktrees side by side: with the default, a second run reuses
// whatever server already listens on 4417, which may be another checkout's.
const PORT = Number(process.env.AUI_E2E_PORT || 4417);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) throw new Error(`AUI_E2E_PORT must be a port number, got "${process.env.AUI_E2E_PORT}"`);

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, ...devices["Desktop Chrome"] },
  // Every browser test runs in Chromium, WebKit (Safari, iPhone) and Firefox.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: /performance\.spec\.ts/ },
    // The performance test times renders on a throttled CPU: alone (one worker, after the other Chromium tests), so other tests
    // running at the same time don't eat into its budget.
    { name: "chromium-perf", use: { ...devices["Desktop Chrome"] }, testMatch: /performance\.spec\.ts/, workers: 1, dependencies: ["chromium"] },
    // Tests tagged @cdp read the DevTools protocol (heap, listener counts, CPU throttling): Chromium only.
    // The agent framework examples (tests/e2e/examples/) test the wiring, not the rendering: Chromium only.
    { name: "webkit", use: { ...devices["Desktop Safari"] }, grepInvert: /@cdp/, testIgnore: /e2e\/examples\// },
    { name: "firefox", use: { ...devices["Desktop Firefox"] }, grepInvert: /@cdp/, testIgnore: /e2e\/examples\// },
  ],
  webServer: { command: "node tests/e2e/server.mjs", port: PORT, reuseExistingServer: !process.env.CI, env: { PORT: String(PORT) } },
});
