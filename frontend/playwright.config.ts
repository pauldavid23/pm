import { defineConfig, devices } from "@playwright/test";

// Runs against the app container. Start it first with scripts/start.
// Note: tests reset the signed-in user's board to the default.
export default defineConfig({
  testDir: "./tests",
  // All tests share one user and one saved board, so run them one at a time
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:8000",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
