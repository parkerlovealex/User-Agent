import { getAdminSessionFromRequest } from "@/lib/admin-auth";
import { getDatabase } from "@/lib/database";
import { issue } from "@/lib/http";
import { isUuid } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getAdminSessionFromRequest(request);
  if (!session) return issue("Authentication required.", 401);
  const params = new URL(request.url).searchParams;
  const action = (params.get("action") ?? "").trim().slice(0, 80) || null;
  const administrator =
    (params.get("administrator") ?? "").trim().slice(0, 254) || null;
  const rawLink = (params.get("link") ?? "").trim();
  const link = rawLink ? (isUuid(rawLink) ? rawLink : null) : null;
  if (rawLink && !link) return issue("Invalid Smartlink filter.", 400);
  const from = params.get("from");
  const to = params.get("to");
  const fromDate =
    from && !Number.isNaN(Date.parse(from)) ? new Date(from).toISOString() : null;
  const toDate =
    to && !Number.isNaN(Date.parse(to)) ? new Date(to).toISOString() : null;
  if ((from && !fromDate) || (to && !toDate)) return issue("Invalid date filter.", 400);
  const securityOnly = params.get("security") === "1";
  const status = (params.get("status") ?? "").trim().slice(0, 40) || null;
  try {
    const rows = await getDatabase().query(
      `SELECT id,actor_email,action,target_smartlink_id,metadata,created_at
       FROM admin_audit_events
       WHERE ($1::text IS NULL OR action=$1::text)
         AND ($2::text IS NULL OR actor_email ILIKE '%'||$2::text||'%')
         AND ($3::uuid IS NULL OR target_smartlink_id=$3::uuid)
         AND ($4::timestamptz IS NULL OR created_at >= $4::timestamptz)
         AND ($5::timestamptz IS NULL OR created_at < $5::timestamptz + interval '1 day')
         AND ($6::boolean=false OR action IN (
           'domain_blocked','domain_unblocked','domain_allowed','domain_allow_removed',
           'security_check_run','quarantine_restored','quarantine_disabled','quarantine_deleted',
           'mfa_enabled','mfa_disabled','session_revoked','sessions_revoked',
           'login_success','login_failure','deletion_request_created','deletion_request_verified',
           'deletion_request_completed','deletion_request_rejected'
         ))
         AND ($7::text IS NULL OR metadata->>'status'=$7::text OR metadata->>'classification'=$7::text)
       ORDER BY created_at DESC,id DESC LIMIT 100`,
      [action, administrator, link, fromDate, toDate, securityOnly, status],
    );
    return Response.json(
      { events: rows },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    logApiError("admin.audit.get", error);
    return issue("Audit search is temporarily unavailable.", 503);
  }
}
