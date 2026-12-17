import { adminWrite, issue, jsonInput } from "@/lib/http";
import { isUuid } from "@/lib/validation";
import { rollbackLinkDestination } from "@/lib/link-lifecycle";
import { logApiError } from "@/lib/diagnostics";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid Smartlink ID.", 400);
  const body = await jsonInput(request, 512);
  if (body instanceof Response) return body;
  const revisionId = (body.value as { revisionId?: unknown })?.revisionId;
  if (
    typeof revisionId !== "number" ||
    !Number.isSafeInteger(revisionId) ||
    revisionId < 1
  )
    return issue("Select a valid destination revision.", 400);
  try {
    return (await rollbackLinkDestination(id, revisionId, auth.email))
      ? Response.json({ ok: true })
      : issue("Revision not found or destination already matches.", 409);
  } catch (error) {
    logApiError("admin.smartlinks.rollback.post", error);
    return issue("Could not roll back the destination.", 503);
  }
}
