import { isAuthorizedCron } from "@/lib/cron-security";
import { getDatabase } from "@/lib/database";
import { issue } from "@/lib/http";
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
  ];
  try {
    const sql = getDatabase();
    const result = await sql.transaction([
      ...tables.map((t) =>
        sql.query(
          `WITH removed AS (DELETE FROM ${t} WHERE expires_at<=now() RETURNING 1) SELECT count(*)::int AS count FROM removed`,
        ),
      ),
      sql`SELECT public.purge_retired_checker_data()`,
    ]);
    return Response.json(
      { deleted: Object.fromEntries(tables.map((t, i) => [t, result[i][0].count])) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return issue("Retention cleanup failed.", 503);
  }
}
