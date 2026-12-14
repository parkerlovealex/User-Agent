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
      ${hashRateLimitKey(`${windowStart.getTime()}:${key}`)}, ${windowStart.toISOString()}::timestamptz, 1,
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

export async function allowAdminLoginAttempt(
  sql: DatabaseClient,
  ipAddress: string | null,
  email: string,
): Promise<boolean> {
  const windowMs = 15 * 60 * 1000;
  const ipAllowed = await allowKey(
    sql,
    `admin-ip:${ipAddress ?? "unknown"}`,
    5,
    windowMs,
  );
  const accountAllowed = await allowKey(
    sql,
    `admin-account:${email.trim().toLowerCase()}`,
    5,
    windowMs,
  );
  return ipAllowed && accountAllowed;
}

export function allowPublicShortenerCreate(
  sql: DatabaseClient,
  ipAddress: string | null,
): Promise<boolean> {
  return allowKey(
    sql,
    `public-shortener-create:${ipAddress ?? "unknown"}`,
    25,
    15 * 60_000,
  );
}

export function allowSlugAvailability(
  sql: DatabaseClient,
  ipAddress: string | null,
): Promise<boolean> {
  return allowKey(
    sql,
    `public-shortener-availability:${ipAddress ?? "unknown"}`,
    45,
    60_000,
  );
}

export function allowAbuseReport(
  sql: DatabaseClient,
  ipAddress: string | null,
): Promise<boolean> {
  return allowKey(
    sql,
    `public-shortener-report:${ipAddress ?? "unknown"}`,
    10,
    60 * 60_000,
  );
}
