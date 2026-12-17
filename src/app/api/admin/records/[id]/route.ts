import { adminWrite, issue, deletionConfirmed } from "@/lib/http";
import { deleteAdminRecord } from "@/lib/admin-data";
import { isUuid } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid record ID.", 400);
  if (!(await deletionConfirmed(request, id)))
    return issue("Confirm this visit ID to delete it.", 400);
  try {
    return (await deleteAdminRecord(id, auth.email))
      ? new Response(null, { status: 204 })
      : issue("Record not found.", 404);
  } catch (error) {
    logApiError("admin.records.delete", error);
    return issue("Could not delete the record.", 503);
  }
}
