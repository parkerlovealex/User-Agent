import { adminWrite, issue, jsonInput } from "@/lib/http";
import { getAdminSessionFromRequest } from "@/lib/admin-auth";
import { getDatabase } from "@/lib/database";
import { classifyDestination } from "@/lib/security-policy";
import { isUuid } from "@/lib/validation";
import { notifySecurity } from "@/lib/security-notifications";
import { logApiError } from "@/lib/diagnostics";

export const dynamic = "force-dynamic";

type LinkRow = {
  id: string;
  name: string;
  slug: string;
  destination_url: string;
  status: string;
  security_status: string;
};

export async function GET(request: Request) {
  const auth = await getAdminSessionFromRequest(request);
  if (!auth) return issue("Authentication required.", 401);
  const linkId = new URL(request.url).searchParams.get("linkId");
  if (linkId && !isUuid(linkId)) return issue("Invalid Smartlink ID.", 400);
  try {
    const rows = linkId
      ? await getDatabase()`SELECT id,smartlink_id,classification,provider,confidence,explanation,requested_by,checked_at
          FROM smartlink_security_checks WHERE smartlink_id=${linkId}::uuid ORDER BY checked_at DESC LIMIT 50`
      : await getDatabase()`SELECT id,smartlink_id,classification,provider,confidence,explanation,requested_by,checked_at
          FROM smartlink_security_checks ORDER BY checked_at DESC LIMIT 50`;
    return Response.json(
      { checks: rows },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    logApiError("admin.security.checks.get", error);
    return issue("Safety check history is unavailable.", 503);
  }
}

export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const body = await jsonInput(request, 1_024);
  if (body instanceof Response) return body;
  const value = body.value;
  const linkId =
    value && typeof value === "object" && "linkId" in value ? value.linkId : null;
  if (!isUuid(linkId)) return issue("Select a valid Smartlink.", 400);
  try {
    const rows = (await getDatabase()`
      SELECT id,name,slug,destination_url,status,security_status
      FROM smartlinks WHERE id=${linkId}::uuid AND deleted_at IS NULL
    `) as LinkRow[];
    const link = rows[0];
    if (!link) return issue("Smartlink not found.", 404);
    const result = await classifyDestination(link.destination_url);
    const sql = getDatabase();
    await sql.transaction([
      sql`INSERT INTO smartlink_security_checks(smartlink_id,classification,provider,explanation,requested_by)
        VALUES (${link.id}::uuid,${result.classification}::text,${result.provider}::text,${result.explanation}::varchar(1000),${auth.email}::text)`,
      sql`UPDATE smartlinks SET
        security_status=CASE WHEN EXISTS (
          SELECT 1 FROM smartlink_quarantine q WHERE q.smartlink_id=smartlinks.id AND q.status='pending'
        ) AND ${result.classification}::text <> 'blocked' THEN 'quarantined' ELSE ${result.classification}::text END,
        security_reason=${result.explanation}::text,security_checked_at=now(),updated_at=now()
        WHERE id=${link.id}::uuid`,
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
        VALUES ('destination_safety_check',${result.classification === "blocked" ? "critical" : result.classification === "suspicious" ? "warning" : "info"}::text,
          ${link.id}::uuid,jsonb_build_object('classification',${result.classification}::text,'provider',${result.provider}::text,'matched_domain',${result.matchedDomain}::text))`,
      sql`INSERT INTO admin_audit_events(actor_email,action,target_smartlink_id,metadata)
        VALUES (${auth.email}::text,'security_check_run',${link.id}::uuid,jsonb_build_object('classification',${result.classification}::text,'provider',${result.provider}::text))`,
    ]);
    if (result.classification === "blocked")
      await notifySecurity("Blocked destination quarantined", "critical");
    else if (result.classification === "suspicious")
      await notifySecurity("Suspicious destination detected", "warning");
    return Response.json(
      { linkId: link.id, slug: link.slug, ...result },
      {
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch (error) {
    logApiError("admin.security.checks.post", error);
    return issue("Safety check could not be completed.", 503);
  }
}
