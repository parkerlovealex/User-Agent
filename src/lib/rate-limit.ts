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
  const expiresAt = new Date(windowStart.getTime() + windowMs + 2 * 60 * 60 * 1000);
  const rows = (await sql`
    INSERT INTO rate_limit_buckets (
      bucket_key_hash, window_start, request_count, expires_at
    )
    VALUES (
      ${key}, ${windowStart.toISOString()}::timestamptz, 1,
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
  return allowKey(sql, hashRateLimitKey(ipAddress ?? "unresolved-client-ip"), 60);
}

export async function allowProviderLookup(sql: DatabaseClient): Promise<boolean> {
  const minute = await allowKey(sql, hashRateLimitKey("ipwho.is-global"), 30);
  if (!minute) return false;
  return allowKey(sql, hashRateLimitKey("ipwho.is-daily"), 900, 86400000);
}

export async function allowAdminLoginAttempt(
  sql: DatabaseClient,
  ipAddress: string | null,
  email: string,
): Promise<boolean> {
  const windowMs = 15 * 60 * 1000;
  const ipAllowed = await allowKey(
    sql,
    hashRateLimitKey(`admin-ip:${ipAddress ?? "unresolved-client-ip"}`),
    5,
    windowMs,
  );
  const accountAllowed = await allowKey(
    sql,
    hashRateLimitKey(`admin-account:${email.trim().toLowerCase()}`),
    5,
    windowMs,
  );
  return ipAllowed && accountAllowed;
}

export async function allowToolLookup(
  sql: DatabaseClient,
  ip: string | null,
): Promise<boolean> {
  const allowed = await allowKey(
    sql,
    hashRateLimitKey(`tools:${ip ?? "unresolved"}`),
    10,
  );
  if (!allowed) return false;
  return allowKey(sql, hashRateLimitKey("tools-global"), 120);
}
