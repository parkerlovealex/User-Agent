import { adminWrite, issue } from "@/lib/http";
import { retryBulkJob } from "@/lib/bulk-jobs";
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
    return (await retryBulkJob(id, auth.email))
      ? Response.json({ retried: true })
      : issue("No retryable failed rows or job is still running.", 409);
  } catch (error) {
    logApiError("admin.bulk.jobs.retry.post", error);
    return issue("Could not retry import job.", 503);
  }
}
