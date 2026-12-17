import { getAdminSessionFromRequest } from "@/lib/admin-auth";
import { issue } from "@/lib/http";
import { failedRowsCsv } from "@/lib/bulk-jobs";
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
    const csv = await failedRowsCsv(id, auth.email);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="smartlink-failed-${id.slice(0, 8)}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logApiError("admin.bulk.jobs.failed-export.get", error);
    return issue("Could not export failed import rows.", 503);
  }
}
