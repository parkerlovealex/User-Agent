import { adminWrite, issue } from "@/lib/http";
import { updateAbuseReport } from "@/lib/smartlinks";
import { isUuid } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;

  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid report ID.", 400);

  try {
    const disabled = await updateAbuseReport(id, "disable", auth.email);
    return disabled
      ? new Response(null, { status: 204 })
      : issue(
          "Report not found or expired, or the Smartlink was not disabled.",
          409,
        );
  } catch (error) {
    logApiError("admin.reports.disable.post", error);
    return issue("The Smartlink could not be disabled for this abuse report.", 503);
  }
}
