import { defineConfig } from "@playwright/test";

const isCI = !!process.env.CI;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30000,
  expect: {
    timeout: 10000,
  },
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  globalSetup: "./tests/e2e/global-setup",
  webServer: {
    command: "pnpm build && pnpm start",
    url: "http://localhost:3000",
    reuseExistingServer: !isCI,
    timeout: 120000,
    env: {
      NODE_ENV: "production",
      PORT: "3000",
      DATABASE_URL: process.env.DATABASE_URL ?? "",
      VITE_API_BASE_URL: "",
      RATE_LIMIT_DISABLED: "true",
    },
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
});
