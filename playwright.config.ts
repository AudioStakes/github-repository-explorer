import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:4327";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.spec.ts",
  outputDir: "test-results",
  forbidOnly: true,
  failOnFlakyTests: true,
  retries: 0,
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        locale: "ja-JP",
        timezoneId: "Asia/Tokyo",
        colorScheme: "light",
      },
    },
  ],
  webServer: {
    command:
      "node --import ./tests/mocks/server.mjs ./node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4327",
    env: { APP_DEPLOYMENT: "local", E2E_MOCKS: "1", GITHUB_TOKEN: "github-test-token" },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: "pipe",
    stderr: "pipe",
    gracefulShutdown: {
      signal: "SIGTERM",
      timeout: 5_000,
    },
  },
});
