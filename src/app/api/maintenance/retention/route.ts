import { isAuthorizedCron } from "@/lib/cron-security";
import { getDatabase } from "@/lib/database";
import { issue } from "@/lib/http";
import { notifySecurity } from "@/lib/security-notifications";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return issue("Unauthorized.", 401);
  const tables = [
    "smartlink_clicks",
    "smartlink_security_counts",
    "smartlink_abuse_reports",
    "rate_limit_buckets",
    "admin_sessions",
    "admin_audit_events",
    "smartlink_security_checks",
    "smartlink_security_events",
    "smartlink_data_deletion_requests",
    "smartlink_bulk_jobs",
  ];
  try {
    const sql = getDatabase();
    const result = await sql.transaction([
      ...tables.map((t) =>
        sql.query(
          `WITH removed AS (DELETE FROM ${t} WHERE expires_at<=now() RETURNING 1) SELECT count(*)::int AS count FROM removed`,
        ),
      ),
      sql`DELETE FROM smartlink_conversions WHERE converted_at < now()-interval '90 days'`,
      sql`DELETE FROM conversion_postback_rate WHERE expires_at<=now()`,
      sql`DELETE FROM conversion_postback_nonces WHERE expires_at<=now()`,
      sql.query(`WITH marked AS (
        UPDATE smartlinks SET expired_at=coalesce(expired_at,clock_timestamp())
        WHERE expired_at IS NULL AND ((expires_at IS NOT NULL AND expires_at<=clock_timestamp())
          OR (scheduled_end_at IS NOT NULL AND scheduled_end_at<=clock_timestamp()))
        RETURNING id
      ), events AS (
        INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
        SELECT id,'system','expired',jsonb_build_object('detected_by','retention_cron') FROM marked
        RETURNING id
      ) SELECT count(*)::int AS count FROM marked`),
      sql`SELECT public.purge_retired_checker_data()`,
    ]);
    return Response.json(
      {
        deleted: Object.fromEntries(tables.map((t, i) => [t, result[i][0].count])),
        expired_marked: result[tables.length][0].count,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    await notifySecurity("Data retention cleanup failed", "critical");
    return issue("Retention cleanup failed.", 503);
  }
}
