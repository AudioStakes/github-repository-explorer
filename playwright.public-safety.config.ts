import { mkdirSync } from "node:fs";
import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

mkdirSync("artifacts/verification/public-safety", { recursive: true });

export default defineConfig({
  ...base,
  testDir: "./tests/public-safety",
  outputDir: "test-results/public-safety",
  webServer: [
    {
      command:
        "node ./node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4497 > artifacts/verification/public-safety/missing-token.log 2>&1",
      env: {
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        APP_DEPLOYMENT: "public",
        GITHUB_TOKEN: "",
        E2E_MOCKS: "",
        NODE_OPTIONS: "",
      },
      url: "http://127.0.0.1:4497",
      reuseExistingServer: false,
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    },
    {
      command:
        "node --import ./tests/public-safety/diagnostic-transport.mjs ./node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4499 > artifacts/verification/public-safety/diagnostic.log 2>&1",
      env: {
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        APP_DEPLOYMENT: "public",
        GITHUB_TOKEN: "invalid-public-safety-token-sentinel",
        E2E_MOCKS: "",
        NODE_OPTIONS: "",
      },
      url: "http://127.0.0.1:4499",
      reuseExistingServer: false,
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    },
  ],
});
