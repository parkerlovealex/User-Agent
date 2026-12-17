import { adminWrite, issue } from "@/lib/http";
import { cancelBulkJob } from "@/lib/bulk-jobs";
import { isUuid } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid job ID.", 400);
  try {
    return (await cancelBulkJob(id, auth.email))
      ? Response.json({ cancelled: true })
      : issue("Job cannot be cancelled.", 409);
  } catch (error) {
    logApiError("admin.bulk.jobs.cancel.post", error);
    return issue("Could not cancel import job.", 503);
  }
}
