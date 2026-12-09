import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: "list",
  timeout: 30000,
  expect: { timeout: 10000 },
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    { name: "chrome", use: { browserName: "chromium", channel: "chrome" } },
    { name: "firefox", use: { browserName: "firefox" } },
    { name: "edge", use: { browserName: "chromium", channel: "msedge" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: false,
    env: {
      SESSION_SECRET: randomBytes(32).toString("hex"),
      ADMIN_EMAIL: "karn.sudipto@gmail.com",
      ADMIN_PASSWORD: randomBytes(32).toString("hex"),
      ADMIN_SESSION_SECRET: randomBytes(32).toString("hex"),
      RATE_LIMIT_SECRET: randomBytes(32).toString("hex"),
      DATABASE_URL: "",
      IP_ENRICHMENT_ENABLED: "0",
      PLAYWRIGHT_LOCAL_HTTP: "1",
    },
    timeout: 120000,
  },
});
