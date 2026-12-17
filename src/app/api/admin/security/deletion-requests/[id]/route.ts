import { adminWrite, issue, jsonInput } from "@/lib/http";
import { getDatabase } from "@/lib/database";
import { isUuid } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid deletion request ID.", 400);
  const body = await jsonInput(request, 1_024);
  if (body instanceof Response) return body;
  const value = body.value;
  const action =
    value && typeof value === "object" && "action" in value ? value.action : null;
  const rawRecordIds =
    value && typeof value === "object" && "recordIds" in value ? value.recordIds : [];
  const recordIds =
    Array.isArray(rawRecordIds) &&
    rawRecordIds.length <= 50 &&
    rawRecordIds.every((item) => isUuid(item))
      ? (rawRecordIds as string[])
      : null;
  if (recordIds === null)
    return issue("Provide at most 50 valid visit record IDs.", 400);
  if (action !== "verify" && action !== "complete" && action !== "reject")
    return issue("Choose verify, complete or reject.", 400);
  try {
    if (action === "verify") {
      const rows = await getDatabase()`
        UPDATE smartlink_data_deletion_requests SET status='verified',verified_at=now(),processed_by=${auth.email}::text
        WHERE id=${id}::uuid AND status='pending' RETURNING id
      `;
      if (!rows.length) return issue("Pending deletion request not found.", 404);
      await getDatabase()`INSERT INTO admin_audit_events(actor_email,action,metadata)
        VALUES (${auth.email}::text,'deletion_request_verified',jsonb_build_object('request_id',${id}::uuid))`;
      return Response.json({ verified: true });
    }
    if (action === "reject") {
      const rows = await getDatabase()`
        UPDATE smartlink_data_deletion_requests SET status='rejected',processed_by=${auth.email}::text,processed_at=now()
        WHERE id=${id}::uuid AND status IN ('pending','verified') RETURNING id
      `;
      if (!rows.length) return issue("Open deletion request not found.", 404);
      await getDatabase()`INSERT INTO admin_audit_events(actor_email,action,metadata)
        VALUES (${auth.email}::text,'deletion_request_rejected',jsonb_build_object('request_id',${id}::uuid))`;
      return Response.json({ rejected: true });
    }
    const rows = await getDatabase().query(
      `WITH target AS MATERIALIZED (
         SELECT id,visitor_cookie_hash FROM smartlink_data_deletion_requests
         WHERE id=$1::uuid AND status='verified'
           AND (visitor_cookie_hash IS NOT NULL OR cardinality($3::uuid[])>0) FOR UPDATE
       ), removed AS (
         DELETE FROM smartlink_clicks c USING target t
         WHERE (t.visitor_cookie_hash IS NOT NULL AND c.visitor_cookie_hash=t.visitor_cookie_hash)
            OR (t.visitor_cookie_hash IS NULL AND c.id=ANY($3::uuid[]))
         RETURNING c.id
       ), completed AS (
         UPDATE smartlink_data_deletion_requests r SET status='completed',processed_by=$2::text,processed_at=now()
         FROM target t WHERE r.id=t.id RETURNING r.id
       ), audit AS (
         INSERT INTO admin_audit_events(actor_email,action,metadata)
         SELECT $2::text,'deletion_request_completed',jsonb_build_object('request_id',id,'deleted_records',(SELECT count(*) FROM removed))
         FROM completed RETURNING id
       ) SELECT (SELECT count(*)::int FROM removed) AS deleted_records,(SELECT count(*) FROM completed)::int AS completed`,
      [id, auth.email, recordIds],
    );
    if (!rows[0]?.completed) {
      const status =
        await getDatabase()`SELECT status,visitor_cookie_hash FROM smartlink_data_deletion_requests WHERE id=${id}::uuid`;
      if (!status.length) return issue("Deletion request not found.", 404);
      if (status[0].status !== "verified")
        return issue("The request must be verified before deletion.", 409);
      return issue(
        "No record locator was supplied. Provide exact visit record IDs from the admin record review; no records were deleted.",
        409,
      );
    }
    return Response.json({ completed: true, deletedRecords: rows[0].deleted_records });
  } catch (error) {
    logApiError("admin.security.deletion-request.patch", error);
    return issue("Deletion request processing failed.", 503);
  }
}
