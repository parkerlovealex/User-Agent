import { adminWrite, issue, jsonInput, deletionConfirmed } from "@/lib/http";
import { updateLink, deleteLink, linkInput } from "@/lib/smartlinks";
import { isUuid } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, { params }: Context) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid ID.", 400);
  const body = await jsonInput(request, 24000);
  if (body instanceof Response) return body;
  const data = linkInput(body.value);
  if (!data)
    return issue("Enter a name, a valid HTTP or HTTPS destination, and a status.", 400);
  try {
    return (await updateLink(id, data, auth.email))
      ? new Response(null, { status: 204 })
      : issue("Smartlink not found.", 404);
  } catch (error) {
    logApiError("admin.smartlinks.patch", error);
    if (error instanceof Error && error.message.startsWith("Public short URLs require"))
      return issue(error.message, 400);
    return issue("Could not update the Smartlink.", 503);
  }
}
export async function DELETE(request: Request, { params }: Context) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid ID.", 400);
  if (!(await deletionConfirmed(request, id)))
    return issue("Confirm this Smartlink ID to delete it and its visits.", 400);
  try {
    return (await deleteLink(id, auth.email))
      ? new Response(null, { status: 204 })
      : issue("Smartlink not found.", 404);
  } catch (error) {
    logApiError("admin.smartlinks.delete", error);
    return issue("Could not delete the Smartlink.", 503);
  }
}
