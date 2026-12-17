import { adminWrite, issue } from "@/lib/http";
import { processBulkJob } from "@/lib/bulk-jobs";
import { isUuid } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";

export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid job ID.", 400);
  try {
    const job = await processBulkJob(id, auth.email, 10);
    return Response.json(job, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    logApiError("admin.bulk.jobs.process.post", error);
    return issue("Could not process import job.", 503);
  }
}
