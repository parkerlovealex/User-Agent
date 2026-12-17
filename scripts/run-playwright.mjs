import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const cli = resolve("node_modules/@playwright/test/cli.js");
const loginRateLimitRun = randomUUID();
const publicShortenerRateLimitRun = randomUUID();
const childEnvironment = {
  ...process.env,
  SMARTLINK_TEST_MODE: "1",
  SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN: loginRateLimitRun,
  SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: publicShortenerRateLimitRun,
};
for (const key of [
  "ADMIN_PASSWORD",
  "ADMIN_SESSION_SECRET",
  "ADMIN_MFA_ENCRYPTION_KEY",
  "SESSION_SECRET",
  "RATE_LIMIT_SECRET",
  "CRON_SECRET",
]) {
  childEnvironment[`SMARTLINK_TEST_${key}`] ??= randomBytes(32).toString("hex");
}

const child = spawn(
  process.execPath,
  [cli, "test", ...process.argv.slice(2)],
  {
    stdio: "inherit",
    env: childEnvironment,
  },
);

child.once("error", (error) => {
  process.stderr.write(`Unable to start Playwright: ${error.message}\n`);
  process.exitCode = 1;
});
child.once("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
