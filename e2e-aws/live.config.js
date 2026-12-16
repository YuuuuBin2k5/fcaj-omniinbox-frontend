import { defineConfig } from "@playwright/test";

// Playwright có thể chụp DOM cho error-context.md dù đã tắt trace.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";

export default defineConfig({
  testDir: ".",
  testMatch: "flows.spec.js",
  projects: [{ name: "aws-sydney" }],
  globalSetup: "./preflight.js",
  outputDir: "../test-results/aws-live",
  preserveOutput: "never",
  reporter: [["./reporter.js"]],
  workers: 1,
  retries: 0,
  maxFailures: 1,
  forbidOnly: true,
  timeout: 150000,
  expect: { timeout: 20000 },
  use: { serviceWorkers: "block", trace: "off", screenshot: "off", video: "off" },
});
