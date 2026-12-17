import type { DatabaseClient } from "./database";
import { hashRateLimitKey } from "./request-security";

type RateLimitRow = { request_count: number | string };

async function allowKey(
  sql: DatabaseClient,
  key: string,
  maximum: number,
  windowMs = 60000,
): Promise<boolean> {
  const windowStart = new Date(Math.floor(Date.now() / windowMs) * windowMs);
  const expiresAt = new Date(windowStart.getTime() + windowMs + 60_000);
  const rows = (await sql`
    INSERT INTO rate_limit_buckets (
      bucket_key_hash, window_start, request_count, expires_at
    )
    VALUES (
      ${hashRateLimitKey(`${windowStart.getTime()}:${key}`)}::char(64), ${windowStart.toISOString()}::timestamptz, 1,
      ${expiresAt.toISOString()}::timestamptz
    )
    ON CONFLICT (bucket_key_hash, window_start)
    DO UPDATE SET request_count = rate_limit_buckets.request_count + 1
    RETURNING request_count
  `) as RateLimitRow[];
  const count = Number(rows[0]?.request_count);
  return Number.isSafeInteger(count) && count > 0 && count <= maximum;
}

export function allowCollectionRequest(
  sql: DatabaseClient,
  ipAddress: string | null,
): Promise<boolean> {
  return allowKey(sql, `collect:${ipAddress ?? "unknown"}`, 60);
}

type AdminLoginRateLimitEnvironment =
  | NodeJS.ProcessEnv
  | {
      SMARTLINK_TEST_MODE?: string;
      SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN?: string;
    };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function adminLoginRateLimitNamespace(
  env: AdminLoginRateLimitEnvironment = process.env,
): string {
  if (env.SMARTLINK_TEST_MODE !== "1") return "";
  const runId = env.SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN;
  if (!runId || !UUID_PATTERN.test(runId)) {
    throw new Error(
      "SMARTLINK_TEST_MODE requires a valid SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN UUID.",
    );
  }
  return `playwright:${runId}:`;
}

export function adminLoginRateLimitBucketKey(
  key: string,
  env: AdminLoginRateLimitEnvironment = process.env,
  testScope?: string,
): string {
  const namespace = adminLoginRateLimitNamespace(env);
  if (!namespace) return key;
  if (testScope === undefined) return `${namespace}${key}`;
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(testScope)) {
    throw new Error("Invalid test-only administrator login scope.");
  }
  return `${namespace}case:${testScope}:${key}`;
}

export async function allowAdminLoginAttempt(
  sql: DatabaseClient,
  ipAddress: string | null,
  email: string,
  testScope?: string,
): Promise<boolean> {
  const windowMs = 15 * 60 * 1000;
  const ipAllowed = await allowKey(
    sql,
    adminLoginRateLimitBucketKey(
      `admin-ip:${ipAddress ?? "unknown"}`,
      process.env,
      testScope,
    ),
    5,
    windowMs,
  );
  const accountAllowed = await allowKey(
    sql,
    adminLoginRateLimitBucketKey(
      `admin-account:${email.trim().toLowerCase()}`,
      process.env,
      testScope,
    ),
    5,
    windowMs,
  );
  return ipAllowed && accountAllowed;
}

type PublicShortenerRateLimitEnvironment =
  | NodeJS.ProcessEnv
  | {
      SMARTLINK_TEST_MODE?: string;
      SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN?: string;
    };

export function publicShortenerRateLimitNamespace(
  env: PublicShortenerRateLimitEnvironment = process.env,
): string {
  if (env.SMARTLINK_TEST_MODE !== "1") return "";
  const runId = env.SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN;
  if (!runId || !UUID_PATTERN.test(runId)) {
    throw new Error(
      "SMARTLINK_TEST_MODE requires a valid " +
        "SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN UUID.",
    );
  }
  return `playwright:${runId}:`;
}

const PUBLIC_SHORTENER_TEST_SCOPE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const PUBLIC_SHORTENER_TEST_SCOPE_HEADER = "x-smartlink-test-public-shortener-scope";

export function getPublicShortenerTestRateLimitScope(
  headers: Headers,
  env: PublicShortenerRateLimitEnvironment = process.env,
): string | undefined {
  if (env.SMARTLINK_TEST_MODE !== "1") return undefined;
  const scope = headers.get(PUBLIC_SHORTENER_TEST_SCOPE_HEADER);
  if (!scope || !PUBLIC_SHORTENER_TEST_SCOPE_PATTERN.test(scope)) {
    throw new Error(
      "SMARTLINK_TEST_MODE requires a valid " +
        "x-smartlink-test-public-shortener-scope header.",
    );
  }
  return scope;
}

export function publicShortenerRateLimitBucketKey(
  key: string,
  env: PublicShortenerRateLimitEnvironment = process.env,
  testScope?: string,
): string {
  const namespace = publicShortenerRateLimitNamespace(env);
  // Test-only scoping is deliberately ignored unless the server itself is in
  // explicit test mode. A client-supplied header cannot alter production keys.
  if (!namespace) return key;
  if (testScope === undefined) return `${namespace}${key}`;
  if (!PUBLIC_SHORTENER_TEST_SCOPE_PATTERN.test(testScope)) {
    throw new Error("Invalid test-only public shortener rate-limit scope.");
  }
  return `${namespace}case:${testScope}:${key}`;
}

export function allowPublicShortenerCreate(
  sql: DatabaseClient,
  ipAddress: string | null,
  testScope?: string,
): Promise<boolean> {
  return allowKey(
    sql,
    publicShortenerRateLimitBucketKey(
      `public-shortener-create:${ipAddress ?? "unknown"}`,
      process.env,
      testScope,
    ),
    25,
    15 * 60_000,
  );
}

export function allowPublicLinkDetection(
  sql: DatabaseClient,
  ipAddress: string | null,
  testScope?: string,
): Promise<boolean> {
  return allowKey(
    sql,
    publicShortenerRateLimitBucketKey(
      `public-link-detection:${ipAddress ?? "unknown"}`,
      process.env,
      testScope,
    ),
    45,
    60_000,
  );
}

export function allowSlugAvailability(
  sql: DatabaseClient,
  ipAddress: string | null,
  testScope?: string,
): Promise<boolean> {
  return allowKey(
    sql,
    publicShortenerRateLimitBucketKey(
      `public-shortener-availability:${ipAddress ?? "unknown"}`,
      process.env,
      testScope,
    ),
    45,
    60_000,
  );
}

export function allowAbuseReport(
  sql: DatabaseClient,
  ipAddress: string | null,
  testScope?: string,
): Promise<boolean> {
  return allowKey(
    sql,
    publicShortenerRateLimitBucketKey(
      `public-shortener-report:${ipAddress ?? "unknown"}`,
      process.env,
      testScope,
    ),
    10,
    60 * 60_000,
  );
}

export function allowLinkPasswordAttempt(
  sql: DatabaseClient,
  ipAddress: string | null,
  linkId: string,
): Promise<boolean> {
  return allowKey(
    sql,
    `link-password:${linkId}:${ipAddress ?? "unknown"}`,
    5,
    15 * 60_000,
  );
}

export function allowDataDeletionRequest(
  sql: DatabaseClient,
  ipAddress: string | null,
): Promise<boolean> {
  return allowKey(
    sql,
    `data-deletion-request:${ipAddress ?? "unknown"}`,
    3,
    60 * 60_000,
  );
}

export function allowPublicQrEvent(
  sql: DatabaseClient,
  ipAddress: string | null,
): Promise<boolean> {
  return allowKey(sql, `public-qr-event:${ipAddress ?? "unknown"}`, 30);
}
