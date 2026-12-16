import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const failures = [];
const env = process.env;
const placeholder = /replace-with|YOUR-NEON|your-project\.vercel\.app/i;
const keys = [
  "SESSION_SECRET",
  "RATE_LIMIT_SECRET",
  "CRON_SECRET",
  "ADMIN_SESSION_SECRET",
];
for (const key of keys) {
  const value = env[key] ?? "";
  if (value.length < 32 || placeholder.test(value))
    failures.push(`${key}: set an independent random secret.`);
}
if (new Set(keys.map((key) => env[key])).size !== keys.length) {
  failures.push("Server secrets must be distinct.");
}
function validateUrl(key, predicate) {
  try {
    const url = new URL(env[key] ?? "");
    if (placeholder.test(url.toString()) || !predicate(url)) throw new Error();
  } catch {
    failures.push(`${key}: invalid or placeholder deployment URL.`);
  }
}
validateUrl(
  "NEXT_PUBLIC_SITE_URL",
  (url) =>
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    url.pathname === "/" &&
    !url.search &&
    !url.hash,
);
validateUrl(
  "DATABASE_URL",
  (url) =>
    ["postgresql:", "postgres:"].includes(url.protocol) &&
    !!url.username &&
    !!url.password &&
    url.hostname.endsWith(".neon.tech") &&
    url.hostname.includes("-pooler.") &&
    ["require", "verify-ca", "verify-full"].includes(url.searchParams.get("sslmode")),
);
if (env.MIGRATION_DATABASE_URL)
  validateUrl("MIGRATION_DATABASE_URL", (url) => {
    const app = new URL(env.DATABASE_URL);
    return (
      ["postgresql:", "postgres:"].includes(url.protocol) &&
      !!url.username &&
      !!url.password &&
      url.hostname === app.hostname.replace("-pooler.", ".") &&
      url.pathname === app.pathname &&
      ["require", "verify-ca", "verify-full"].includes(url.searchParams.get("sslmode"))
    );
  });
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.ADMIN_EMAIL?.trim() ?? ""))
  failures.push("ADMIN_EMAIL: configure the owner account.");
const password = env.ADMIN_PASSWORD ?? "";
if (password.length < 16 || password.length > 256 || placeholder.test(password))
  failures.push("ADMIN_PASSWORD: configure a unique password of 16–256 characters.");
if (env.PLAYWRIGHT_LOCAL_HTTP)
  failures.push("PLAYWRIGHT_LOCAL_HTTP: unset outside local tests.");
if (
  env.SMARTLINK_TEST_MODE ||
  env.SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN ||
  env.SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN
)
  failures.push("Test-only SMARTLINK rate-limit flags must be unset for deployment.");
if (failures.length) {
  process.stderr.write(failures.join("\n") + "\n");
  process.exitCode = 1;
} else {
  process.stdout.write(
    "Deployment environment shape checks passed. Verify live credentials during deployment.\n",
  );
}
