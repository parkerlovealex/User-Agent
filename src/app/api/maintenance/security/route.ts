import { isAuthorizedCron } from "@/lib/cron-security";
import { getDatabase } from "@/lib/database";
import { classifyDestination } from "@/lib/security-policy";
import { notifySecurity } from "@/lib/security-notifications";
import { issue } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type LinkRow = {
  id: string;
  name: string;
  slug: string;
  destination_url: string;
  status: string;
  security_status: string;
};

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return issue("Unauthorized.", 401);
  try {
    const links = (await getDatabase()`
      SELECT s.id,s.name,s.slug,s.destination_url,s.status,s.security_status
      FROM smartlinks s
      WHERE s.status='active' AND s.deleted_at IS NULL AND s.archived_at IS NULL
        AND s.security_status NOT IN ('quarantined','blocked')
        AND (s.security_checked_at IS NULL OR s.security_checked_at<now()-interval '24 hours')
      ORDER BY s.security_checked_at NULLS FIRST,s.created_at
      LIMIT 50
    `) as LinkRow[];
    let blocked = 0;
    let suspicious = 0;
    let checked = 0;
    for (const link of links) {
      const result = await classifyDestination(link.destination_url);
      const sql = getDatabase();
      await sql.transaction([
        sql`INSERT INTO smartlink_security_checks(smartlink_id,classification,provider,explanation,requested_by)
          VALUES (${link.id}::uuid,${result.classification}::text,${result.provider}::text,${result.explanation}::text,'system-cron')`,
        sql`UPDATE smartlinks SET security_status=${result.classification}::text,security_reason=${result.explanation}::text,
          security_checked_at=now(),updated_at=now() WHERE id=${link.id}::uuid`,
        ...(result.classification === "blocked"
          ? [
              sql`INSERT INTO smartlink_quarantine(smartlink_id,detection_source,reason,confidence,status,previous_link_status,previous_security_status)
            VALUES (${link.id}::uuid,${result.provider}::text,${result.explanation}::text,NULL,'pending',${link.status}::text,${link.security_status}::text)
            ON CONFLICT(smartlink_id) DO UPDATE SET detection_source=EXCLUDED.detection_source,
              reason=EXCLUDED.reason,confidence=1,status='pending',reviewed_by=NULL,reviewed_at=NULL`,
              sql`UPDATE smartlinks SET security_status='quarantined' WHERE id=${link.id}::uuid`,
            ]
          : []),
        sql`INSERT INTO smartlink_security_events(event_type,severity,target_smartlink_id,detail)
          VALUES ('scheduled_destination_check',${result.classification === "blocked" ? "critical" : result.classification === "suspicious" ? "warning" : "info"}::text,
            ${link.id}::uuid,jsonb_build_object('classification',${result.classification}::text,'provider',${result.provider}::text))`,
      ]);
      checked++;
      if (result.classification === "blocked") blocked++;
      if (result.classification === "suspicious") suspicious++;
    }
    if (blocked) await notifySecurity("Blocked destination quarantined", "critical");
    else if (suspicious)
      await notifySecurity("Suspicious destination detected", "warning");
    return Response.json(
      {
        checked,
        blocked,
        suspicious,
        provider: "local-policy",
        note: "No external reputation provider is configured.",
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch {
    await notifySecurity("Critical application security event", "critical");
    return issue("Scheduled safety checks failed.", 503);
  }
}
