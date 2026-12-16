import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:5189";

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: true,
  workers: 2,
  retries: 0,
  expect: { timeout: 8000 },
  use: {
    baseURL,
    browserName: "chromium",
    viewport: { width: 1600, height: 1000 },
    reducedMotion: "reduce",
    serviceWorkers: "block",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node e2e/server.mjs",
    url: baseURL,
    reuseExistingServer: false,
  },
});
