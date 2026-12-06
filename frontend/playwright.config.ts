import { defineConfig, devices } from "@playwright/test";

// Run with scripts/test-e2e: it starts a separate test copy of the app on port 8001
// (own database) and removes it afterwards. Tests reset the board, so never point
// BASE_URL at the app you use (port 8000).
export default defineConfig({
  testDir: "./tests",
  // All tests share one user and one saved board, so run them one at a time
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:8001",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
