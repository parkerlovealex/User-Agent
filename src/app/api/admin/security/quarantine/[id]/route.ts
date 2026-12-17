import { adminWrite, issue, jsonInput } from "@/lib/http";
import { getDatabase } from "@/lib/database";
import { logApiError } from "@/lib/diagnostics";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0)
    return issue("Invalid quarantine item.", 400);
  const body = await jsonInput(request, 1_024);
  if (body instanceof Response) return body;
  const value = body.value;
  const action =
    value && typeof value === "object" && "action" in value ? value.action : null;
  if (action !== "restore" && action !== "disable" && action !== "delete")
    return issue("Choose restore, disable or delete.", 400);
  try {
    const rows =
      action === "restore"
        ? await getDatabase().query(
            `WITH item AS MATERIALIZED (
             SELECT id,smartlink_id,previous_link_status,previous_security_status
             FROM smartlink_quarantine WHERE id=$1::bigint AND status='pending' FOR UPDATE
           ), changed AS (
             UPDATE smartlinks s SET status=coalesce(i.previous_link_status,'active'),
               security_status=coalesce(i.previous_security_status,'unknown'),security_reason=NULL,updated_at=now()
             FROM item i WHERE s.id=i.smartlink_id RETURNING s.id
           ), reviewed AS (
             UPDATE smartlink_quarantine q SET status='restored',reviewed_by=$2::text,reviewed_at=now()
             FROM item i WHERE q.id=i.id AND EXISTS (SELECT 1 FROM changed) RETURNING q.smartlink_id
           ), audit AS (
             INSERT INTO admin_audit_events(actor_email,action,target_smartlink_id,metadata)
             SELECT $2::text,'quarantine_restored',smartlink_id,'{}'::jsonb FROM reviewed RETURNING id
           ) SELECT smartlink_id FROM reviewed`,
            [id, auth.email],
          )
        : action === "disable"
          ? await getDatabase().query(
              `WITH item AS MATERIALIZED (
               SELECT id,smartlink_id FROM smartlink_quarantine WHERE id=$1::bigint AND status='pending' FOR UPDATE
             ), changed AS (
               UPDATE smartlinks s SET status='inactive',security_status='blocked',updated_at=now()
               FROM item i WHERE s.id=i.smartlink_id RETURNING s.id
             ), reviewed AS (
               UPDATE smartlink_quarantine q SET status='disabled',reviewed_by=$2::text,reviewed_at=now()
               FROM item i WHERE q.id=i.id AND EXISTS (SELECT 1 FROM changed) RETURNING q.smartlink_id
             ), audit AS (
               INSERT INTO admin_audit_events(actor_email,action,target_smartlink_id,metadata)
               SELECT $2::text,'quarantine_disabled',smartlink_id,'{}'::jsonb FROM reviewed RETURNING id
             ) SELECT smartlink_id FROM reviewed`,
              [id, auth.email],
            )
          : await getDatabase().query(
              `WITH item AS MATERIALIZED (
               SELECT id,smartlink_id FROM smartlink_quarantine WHERE id=$1::bigint AND status='pending' FOR UPDATE
             ), changed AS (
               UPDATE smartlinks s SET status='inactive',deleted_at=now(),updated_at=now()
               FROM item i WHERE s.id=i.smartlink_id RETURNING s.id
             ), reviewed AS (
               UPDATE smartlink_quarantine q SET status='deleted',reviewed_by=$2::text,reviewed_at=now()
               FROM item i WHERE q.id=i.id AND EXISTS (SELECT 1 FROM changed) RETURNING q.smartlink_id
             ), audit AS (
               INSERT INTO admin_audit_events(actor_email,action,target_smartlink_id,metadata)
               SELECT $2::text,'quarantine_deleted',smartlink_id,'{"soft_delete":true}'::jsonb FROM reviewed RETURNING id
             ) SELECT smartlink_id FROM reviewed`,
              [id, auth.email],
            );
    if (!rows.length) return issue("Pending quarantine item not found.", 404);
    await getDatabase()`INSERT INTO smartlink_security_events(event_type,severity,target_smartlink_id,detail)
      VALUES (${`quarantine_${action}`}::varchar(80),'warning',${rows[0].smartlink_id}::uuid,jsonb_build_object('actor',${auth.email}::text))`;
    return Response.json(
      { action, reviewed: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logApiError("admin.security.quarantine.patch", error);
    return issue("Quarantine action could not be completed.", 503);
  }
}
