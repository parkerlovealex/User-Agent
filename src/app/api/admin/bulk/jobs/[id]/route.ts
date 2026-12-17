import { getAdminSessionFromRequest } from "@/lib/admin-auth";
import { issue } from "@/lib/http";
import { getBulkJob } from "@/lib/bulk-jobs";
import { isUuid } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await getAdminSessionFromRequest(request);
  if (!auth) return issue("Authentication required.", 401);
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid job ID.", 400);
  try {
    const job = await getBulkJob(id, auth.email);
    return job
      ? Response.json(job, { headers: { "Cache-Control": "private, no-store" } })
      : issue("Import job not found.", 404);
  } catch (error) {
    logApiError("admin.bulk.jobs.get", error);
    return issue("Could not read import job.", 503);
  }
}
