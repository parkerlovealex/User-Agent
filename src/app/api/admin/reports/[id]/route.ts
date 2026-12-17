import { adminWrite, issue, jsonInput } from "@/lib/http";
import { updateAbuseReport } from "@/lib/smartlinks";
import { isUuid, isObject, onlyKeys } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid report ID.", 400);
  const body = await jsonInput(request, 256);
  if (body instanceof Response) return body;
  if (
    !isObject(body.value) ||
    !onlyKeys(body.value, ["action"]) ||
    !["review", "dismiss"].includes(String(body.value.action))
  )
    return issue("Choose a valid report action.", 400);
  try {
    const updated = await updateAbuseReport(
      id,
      body.value.action as "review" | "dismiss",
      auth.email,
    );
    return updated
      ? new Response(null, { status: 204 })
      : issue("Report not found or expired.", 404);
  } catch (error) {
    logApiError("admin.reports.patch", error);
    return issue("The report could not be updated.", 503);
  }
}
