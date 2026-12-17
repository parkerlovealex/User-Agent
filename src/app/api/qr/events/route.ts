import { getDatabase } from "@/lib/database";
import { issue, jsonInput } from "@/lib/http";
import { allowPublicQrEvent } from "@/lib/rate-limit";
import { getClientIp, isSameOrigin } from "@/lib/request-security";
import { isObject } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";

const formats = ["png", "svg", "jpg", "pdf"] as const;

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  const parsed = await jsonInput(request, 512);
  if (parsed instanceof Response) return parsed;

  const value = parsed.value;
  if (
    !isObject(value) ||
    Object.keys(value).some((key) => !["slug", "format"].includes(key)) ||
    typeof value.slug !== "string" ||
    !/^[A-Za-z0-9_-]{1,32}$/.test(value.slug) ||
    typeof value.format !== "string" ||
    !(formats as readonly string[]).includes(value.format)
  ) {
    return issue("Provide a valid short-code and QR format.", 400);
  }

  try {
    const sql = getDatabase();
    const allowed = await allowPublicQrEvent(
      sql,
      getClientIp(request.headers),
    );
    if (!allowed) return issue("QR event limit reached.", 429);

    const rows = await sql.query(
      `INSERT INTO smartlink_qr_events(smartlink_id,event_type,format)
       SELECT s.id,'downloaded',$2::text FROM smartlinks s
       JOIN smartlink_qr_designs q ON q.smartlink_id=s.id
       WHERE s.slug=$1::varchar(32) AND s.qr_enabled=true AND s.deleted_at IS NULL
         AND s.archived_at IS NULL
         AND (q.design->>'expiresAt' IS NULL OR (q.design->>'expiresAt')::timestamptz>now())
       RETURNING id`,
      [value.slug, value.format],
    );
    return rows.length
      ? Response.json({ recorded: true })
      : issue("QR code is not available.", 404);
  } catch (error) {
    logApiError("public.qr.events.post", error);
    return issue("Could not record QR download.", 503);
  }
}
