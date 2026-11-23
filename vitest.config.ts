import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("./node_modules/next/dist/compiled/server-only/empty.js", import.meta.url),
      ),
    },
  },
  test: {
    name: "domain-and-boundaries",
    include: ["src/**/*.test.{ts,tsx}", "tests/{unit,integration}/**/*.test.{ts,tsx}"],
    environment: "node",
    globals: false,
    allowOnly: false,
    passWithNoTests: false,
    retry: 0,
    isolate: true,
    clearMocks: true,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    testTimeout: 5_000,
    hookTimeout: 10_000,
    maxConcurrency: 1,
    expect: {
      requireAssertions: true,
    },
    sequence: {
      concurrent: false,
    },
    coverage: {
      enabled: false,
      provider: "v8",
      reporter: ["text-summary", "html", "json-summary"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.{js,jsx,ts,tsx}"],
    },
  },
});
