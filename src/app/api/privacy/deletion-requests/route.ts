import { getDatabase } from "@/lib/database";
import { allowDataDeletionRequest } from "@/lib/rate-limit";
import { getClientIp, isSameOrigin } from "@/lib/request-security";
import { issue, jsonInput } from "@/lib/http";
import { visitorCookieHash } from "@/lib/collection";
import { logApiError } from "@/lib/diagnostics";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  const body = await jsonInput(request, 2_048);
  if (body instanceof Response) return body;
  const value = body.value;
  if (!value || typeof value !== "object" || Array.isArray(value))
    return issue("Invalid deletion request.", 400);
  const email =
    "email" in value && typeof value.email === "string"
      ? value.email.trim().toLowerCase()
      : "";
  const note =
    "note" in value && typeof value.note === "string" ? value.note.trim() : "";
  if (
    Object.keys(value).some((key) => !["email", "note"].includes(key)) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    note.length > 500 ||
    /[\p{Cc}\p{Cs}]/u.test(note)
  ) {
    return issue(
      "Enter a valid contact email and a note of 500 characters or fewer.",
      400,
    );
  }
  try {
    const sql = getDatabase();
    if (!(await allowDataDeletionRequest(sql, getClientIp(request.headers)))) {
      return issue("Deletion request limit reached. Please try again later.", 429);
    }
    const cookieHash = visitorCookieHash(request.headers);
    const rows = await sql`
      INSERT INTO smartlink_data_deletion_requests(
        contact_email,request_note,visitor_cookie_hash,status,verified_at
      ) VALUES (
        ${email}::text,${note}::text,${cookieHash}::char(64),${cookieHash ? "verified" : "pending"}::text,
        CASE WHEN ${cookieHash}::text IS NOT NULL THEN now() ELSE NULL END
      )
      RETURNING id,status
    `;
    await sql`INSERT INTO smartlink_security_events(event_type,severity,detail)
      VALUES ('deletion_request_created','info',jsonb_build_object('browser_cookie_verified',${Boolean(cookieHash)}::boolean))`;
    await sql`INSERT INTO admin_audit_events(actor_email,action,metadata)
      VALUES ('public','deletion_request_created',jsonb_build_object('request_id',${rows[0].id}::uuid,'browser_cookie_verified',${Boolean(cookieHash)}::boolean))`;
    return Response.json(
      {
        submitted: true,
        requestId: rows[0].id,
        status: rows[0].status,
        message: cookieHash
          ? "Your browser ownership was verified using the first-party Smartlink cookie. The owner will review the request before deletion."
          : "Your request was received. The owner must verify your identity and identify the relevant records before processing.",
      },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    logApiError("privacy.deletion-request.post", error);
    return issue("The deletion request could not be submitted.", 503);
  }
}
