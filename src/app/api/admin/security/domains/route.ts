import { adminWrite, issue, jsonInput } from "@/lib/http";
import { getDatabase } from "@/lib/database";
import { normalizeDomain } from "@/lib/security-policy";
import { logApiError } from "@/lib/diagnostics";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const body = await jsonInput(request, 2_048);
  if (body instanceof Response) return body;
  const value = body.value;
  if (!value || typeof value !== "object" || Array.isArray(value))
    return issue("Invalid domain request.", 400);
  const kind = "kind" in value ? value.kind : null;
  const domain = normalizeDomain("domain" in value ? value.domain : null);
  const noteValue = "note" in value ? value.note : "";
  if (
    (kind !== "blocked" && kind !== "allowed") ||
    !domain ||
    typeof noteValue !== "string" ||
    noteValue.length > 500
  ) {
    return issue("Enter a valid domain and select blocked or allowed.", 400);
  }
  const note = noteValue.trim();
  try {
    const rows =
      kind === "blocked"
        ? await getDatabase()`INSERT INTO smartlink_blocked_domains(domain,reason,created_by)
          VALUES (${domain}::text,${note}::varchar(500),${auth.email}::text)
          ON CONFLICT(domain) DO UPDATE SET reason=EXCLUDED.reason
          RETURNING id,domain`
        : await getDatabase()`INSERT INTO smartlink_allowed_domains(domain,note,created_by)
          VALUES (${domain}::text,${note}::varchar(500),${auth.email}::text)
          ON CONFLICT(domain) DO UPDATE SET note=EXCLUDED.note
          RETURNING id,domain`;
    const action = kind === "blocked" ? "domain_blocked" : "domain_allowed";
    await getDatabase()`INSERT INTO admin_audit_events(actor_email,action,metadata)
      VALUES (${auth.email}::text,${action}::text,jsonb_build_object('domain',${domain}::text,'note',${note}::text))`;
    await getDatabase()`INSERT INTO smartlink_security_events(event_type,severity,detail)
      VALUES (${action}::varchar(80),'info',jsonb_build_object('domain',${domain}::text))`;
    return Response.json(
      { domain: rows[0] },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logApiError("admin.security.domains.post", error);
    return issue("Could not save domain policy.", 503);
  }
}

export async function DELETE(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const body = await jsonInput(request, 1_024);
  if (body instanceof Response) return body;
  const value = body.value;
  if (!value || typeof value !== "object" || Array.isArray(value))
    return issue("Invalid domain request.", 400);
  const kind = "kind" in value ? value.kind : null;
  const id = "id" in value ? Number(value.id) : NaN;
  if (
    (kind !== "blocked" && kind !== "allowed") ||
    !Number.isSafeInteger(id) ||
    id <= 0
  )
    return issue("Invalid domain identifier.", 400);
  try {
    const rows =
      kind === "blocked"
        ? await getDatabase()`DELETE FROM smartlink_blocked_domains WHERE id=${id}::bigint RETURNING domain`
        : await getDatabase()`DELETE FROM smartlink_allowed_domains WHERE id=${id}::bigint RETURNING domain`;
    if (!rows.length) return issue("Domain policy entry not found.", 404);
    const action = kind === "blocked" ? "domain_unblocked" : "domain_allow_removed";
    await getDatabase()`INSERT INTO admin_audit_events(actor_email,action,metadata)
      VALUES (${auth.email}::text,${action}::text,jsonb_build_object('domain',${rows[0].domain}::text))`;
    return Response.json(
      { removed: rows[0].domain },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logApiError("admin.security.domains.delete", error);
    return issue("Could not remove domain policy.", 503);
  }
}
