import { NextResponse } from "next/server";
import { isAuthorizedCron } from "@/lib/cron-security";
import { getDatabase, type DatabaseClient } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 10;

type CountRow = { count: number | string };

function deletedCount(rows: CountRow[]): number {
  return Number(rows[0]?.count ?? 0);
}

async function deleteExpiredPageViews(sql: DatabaseClient): Promise<number> {
  const rows = (await sql`
    WITH deleted AS (
      DELETE FROM page_views WHERE expires_at <= NOW() RETURNING 1
    )
    SELECT COUNT(*)::int AS count FROM deleted
  `) as CountRow[];
  return deletedCount(rows);
}

async function deleteExpiredConsents(sql: DatabaseClient): Promise<number> {
  const rows = (await sql`
    WITH deleted AS (
      DELETE FROM consent_records WHERE expires_at <= NOW() RETURNING 1
    )
    SELECT COUNT(*)::int AS count FROM deleted
  `) as CountRow[];
  return deletedCount(rows);
}

async function deleteExpiredSessions(sql: DatabaseClient): Promise<number> {
  const rows = (await sql`
    WITH deleted AS (
      DELETE FROM visitor_sessions WHERE expires_at <= NOW() RETURNING 1
    )
    SELECT COUNT(*)::int AS count FROM deleted
  `) as CountRow[];
  return deletedCount(rows);
}

async function deleteExpiredIpCache(sql: DatabaseClient): Promise<number> {
  const rows = (await sql`
    WITH deleted AS (
      DELETE FROM ip_intelligence_cache WHERE expires_at <= NOW() RETURNING 1
    )
    SELECT COUNT(*)::int AS count FROM deleted
  `) as CountRow[];
  return deletedCount(rows);
}

async function deleteExpiredRateLimits(sql: DatabaseClient): Promise<number> {
  const rows = (await sql`
    WITH deleted AS (
      DELETE FROM rate_limit_buckets WHERE expires_at <= NOW() RETURNING 1
    )
    SELECT COUNT(*)::int AS count FROM deleted
  `) as CountRow[];
  return deletedCount(rows);
}

async function deleteExpiredAdminSessions(sql: DatabaseClient): Promise<number> {
  const rows = (await sql`
    WITH deleted AS (
      DELETE FROM admin_sessions WHERE expires_at <= NOW() RETURNING 1
    )
    SELECT COUNT(*)::int AS count FROM deleted
  `) as CountRow[];
  return deletedCount(rows);
}

async function deleteExpiredAdminAudit(sql: DatabaseClient): Promise<number> {
  const rows = (await sql`
    WITH deleted AS (
      DELETE FROM admin_audit_events WHERE expires_at <= NOW() RETURNING 1
    )
    SELECT COUNT(*)::int AS count FROM deleted
  `) as CountRow[];
  return deletedCount(rows);
}

async function deleteExpiredRecords(sql: DatabaseClient) {
  const pageViews = await deleteExpiredPageViews(sql);
  const consentRecords = await deleteExpiredConsents(sql);
  const sessions = await deleteExpiredSessions(sql);
  const ipCacheEntries = await deleteExpiredIpCache(sql);
  const rateLimitBuckets = await deleteExpiredRateLimits(sql);
  const adminSessions = await deleteExpiredAdminSessions(sql);
  const adminAuditEvents = await deleteExpiredAdminAudit(sql);
  return {
    pageViews,
    consentRecords,
    sessions,
    ipCacheEntries,
    rateLimitBuckets,
    adminSessions,
    adminAuditEvents,
  };
}

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const deleted = await deleteExpiredRecords(getDatabase());
    return NextResponse.json({ deleted }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Retention cleanup failed." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
