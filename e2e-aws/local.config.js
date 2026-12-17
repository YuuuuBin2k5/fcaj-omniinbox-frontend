import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

export default defineConfig({
  testDir: ".",
  testMatch: "flows.spec.js",
  projects: [{ name: "offline" }],
  reporter: process.env.OMNI_REPORT_RUN
    ? [["list"], ["../scripts/acceptance/recorder.mjs"]]
    : undefined,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 60000,
  expect: { timeout: 8000 },
  outputDir: "../test-results/aws-local",
  use: { serviceWorkers: "block" },
  webServer: {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    command: "node e2e/server.mjs",
    url: "http://127.0.0.1:5189",
    reuseExistingServer: false,
  },
});
