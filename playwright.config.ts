import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";
const db = process.env.SMARTLINK_TEST_DATABASE_URL;
const loginRateLimitRun = process.env.SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN;
const publicShortenerRateLimitRun =
  process.env.SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN;
const rateLimitRunPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
if (!loginRateLimitRun || !rateLimitRunPattern.test(loginRateLimitRun)) {
  throw new Error(
    "Playwright requires a shared SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN UUID. Use npm run test:e2e, npm run test:unit, or npm run test:local.",
  );
}
if (
  !publicShortenerRateLimitRun ||
  !rateLimitRunPattern.test(publicShortenerRateLimitRun)
) {
  throw new Error(
    "Playwright requires a shared " +
      "SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN UUID. " +
      "Use npm run test:e2e, npm run test:unit, or npm run test:local.",
  );
}
process.env.SMARTLINK_TEST_MODE = "1";
const baseURL = "http://127.0.0.1:3000";
for (const key of [
  "ADMIN_PASSWORD",
  "ADMIN_SESSION_SECRET",
  "ADMIN_MFA_ENCRYPTION_KEY",
  "SESSION_SECRET",
  "RATE_LIMIT_SECRET",
  "CRON_SECRET",
])
  process.env[`SMARTLINK_TEST_${key}`] ??= randomBytes(32).toString("hex");
const env = Object.fromEntries(
  [
    "ADMIN_PASSWORD",
    "ADMIN_SESSION_SECRET",
    "ADMIN_MFA_ENCRYPTION_KEY",
    "SESSION_SECRET",
    "RATE_LIMIT_SECRET",
    "CRON_SECRET",
  ].map((k) => [k, process.env[`SMARTLINK_TEST_${k}`]!]),
);
const binary = (name: string) =>
  process.env[`SMARTLINK_TEST_${name}_PATH`]
    ? { executablePath: process.env[`SMARTLINK_TEST_${name}_PATH`] }
    : {};
const common = {
  testMatch: /(?:workflow|public-cross-browser)\.spec\.ts/,
  dependencies: ["setup"],
  use: { storageState: "test-results/.auth/owner.json" },
};
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: "list",
  timeout: 60000,
  expect: { timeout: 10000 },
  use: { baseURL, actionTimeout: 12000, viewport: { width: 1280, height: 800 } },
  projects: [
    {
      name: "logic",
      testMatch:
        /(?:^|[\/\\])(?:device|catalog|shortener|qr|import|remote-security|totp|rate-limit)\.spec\.ts$/,
    },
    { name: "setup", testMatch: /setup\.spec\.ts/ },
    {
      name: "database",
      testMatch:
        /(database|engine|lifecycle|bulk-import|qr-workflow|security-db|dashboard)\.spec\.ts/,
      dependencies: ["setup"],
      use: {
        ...common.use,
        browserName: "chromium",
        launchOptions: binary("CHROMIUM"),
      },
    },
    {
      ...common,
      name: "chromium",
      use: {
        ...common.use,
        browserName: "chromium",
        launchOptions: binary("CHROMIUM"),
      },
    },
    {
      ...common,
      name: "chrome",
      use: {
        ...common.use,
        browserName: "chromium",
        channel: "chrome",
        launchOptions: binary("CHROME"),
      },
    },
    {
      ...common,
      name: "edge",
      use: {
        ...common.use,
        browserName: "chromium",
        channel: "msedge",
        launchOptions: binary("EDGE"),
      },
    },
    { ...common, name: "firefox", use: { ...common.use, browserName: "firefox" } },
    {
      ...common,
      name: "webkit",
      testMatch: /(workflow|public-cross-browser)\.spec\.ts/,
      use: { ...common.use, browserName: "webkit", launchOptions: binary("WEBKIT") },
    },
    {
      ...common,
      name: "android",
      testMatch: /(workflow|public-cross-browser)\.spec\.ts/,
      use: {
        ...devices["Pixel 7"],
        ...common.use,
        browserName: "chromium",
        launchOptions: binary("CHROMIUM"),
      },
    },
    {
      ...common,
      name: "ios",
      testMatch: /(workflow|public-cross-browser)\.spec\.ts/,
      use: {
        ...devices["iPhone 13"],
        ...common.use,
        browserName: "webkit",
        launchOptions: binary("WEBKIT"),
      },
    },
  ],
  // Two separate local processes use the same disposable database. Only the
  // simulated Vercel process trusts its forwarded IP header and uses secure cookies.
  webServer: db
    ? [3000, 3001].map((port) => ({
        command: `npm run start -- --hostname 127.0.0.1 --port ${port}`,
        url: `http://127.0.0.1:${port}`,
        reuseExistingServer: false,
        timeout: 90000,
        env: {
          ...env,
          SMARTLINK_TEST_MODE: "1",
          SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN: loginRateLimitRun,
          SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: publicShortenerRateLimitRun,
          DATABASE_URL: db,
          ADMIN_EMAIL:
            port === 3001 ? "secure-owner@example.test" : "owner@example.test",
          VERCEL: port === 3001 ? "1" : "",
          PLAYWRIGHT_LOCAL_HTTP: port === 3000 ? "1" : "",
          NEXT_PUBLIC_SITE_URL: baseURL,
        },
      }))
    : undefined,
});
