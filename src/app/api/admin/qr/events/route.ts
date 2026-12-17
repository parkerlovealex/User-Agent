import { adminWrite, issue, jsonInput } from "@/lib/http";
import { getDatabase } from "@/lib/database";
import { isObject, isUuid } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";

const formats = ["png", "svg", "jpg", "pdf", "zip"] as const;
type QrFormat = (typeof formats)[number];

export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const parsed = await jsonInput(request, 1_024);
  if (parsed instanceof Response) return parsed;
  const value = parsed.value;
  if (
    !isObject(value) ||
    Object.keys(value).some((key) => !["linkId", "format"].includes(key)) ||
    typeof value.linkId !== "string" ||
    !isUuid(value.linkId) ||
    typeof value.format !== "string" ||
    !(formats as readonly string[]).includes(value.format)
  )
    return issue("Provide a valid Smartlink ID and QR export format.", 400);
  try {
    const rows = await getDatabase().query(
      `INSERT INTO smartlink_qr_events(smartlink_id,event_type,format)
       SELECT id,'downloaded',$2::text FROM smartlinks
       WHERE id=$1::uuid AND qr_enabled=true AND deleted_at IS NULL AND archived_at IS NULL
       RETURNING id`,
      [value.linkId, value.format as QrFormat],
    );
    return rows.length
      ? Response.json({ recorded: true })
      : issue("Smartlink is not available for QR export.", 404);
  } catch (error) {
    logApiError("admin.qr.events.post", error);
    return issue("Could not record QR export.", 503);
  }
}
