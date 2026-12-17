import { adminWrite, issue, jsonInput } from "@/lib/http";
import { getDatabase } from "@/lib/database";
import { isObject, isUuid } from "@/lib/validation";
import { parseQrDesign } from "@/lib/qr-design";
import { qrSvg, encodeQr } from "@/lib/qr";
import { getSiteUrl } from "@/lib/site-url";
import { logApiError } from "@/lib/diagnostics";

export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const parsed = await jsonInput(request, 8_192);
  if (parsed instanceof Response) return parsed;
  const value = parsed.value;
  if (
    !isObject(value) ||
    Object.keys(value).some((key) => !["linkId", "design"].includes(key))
  )
    return issue("Provide a Smartlink ID and QR design.", 400);
  if (typeof value.linkId !== "string" || !isUuid(value.linkId))
    return issue("Invalid Smartlink ID.", 400);
  const design = parseQrDesign(value.design);
  if (!design) return issue("QR design contains unsupported values.", 400);

  let link: Array<{ slug: string }>;
  try {
    link = (await getDatabase().query(
      `SELECT slug FROM smartlinks WHERE id=$1::uuid AND qr_enabled=true
       AND deleted_at IS NULL AND archived_at IS NULL`,
      [value.linkId],
    )) as Array<{ slug: string }>;
  } catch (error) {
    logApiError("admin.qr.design.lookup", error);
    return issue("QR design service is temporarily unavailable.", 503);
  }
  if (!link[0]) return issue("Smartlink is not available for QR generation.", 404);

  const dynamicUrl = new URL(`/${String(link[0].slug)}`, getSiteUrl());
  dynamicUrl.searchParams.set("qr", "1");
  const url = dynamicUrl.href;
  // Rendering errors are user input errors; database failures are handled separately.
  try {
    qrSvg(encodeQr(url, design.level), design);
  } catch (error) {
    return issue(
      error instanceof Error ? error.message : "QR design cannot be rendered.",
      400,
    );
  }

  try {
    await getDatabase().query(
      `INSERT INTO smartlink_qr_designs(smartlink_id,design)
       VALUES ($1::uuid,$2::jsonb)
       ON CONFLICT(smartlink_id) DO UPDATE SET design=EXCLUDED.design,updated_at=now()`,
      [value.linkId, JSON.stringify(design)],
    );
    return Response.json(
      { saved: true, design },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    logApiError("admin.qr.design.save", error);
    return issue("Could not save QR design.", 503);
  }
}
