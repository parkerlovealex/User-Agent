import { adminWrite, issue, jsonInput } from "@/lib/http";
import { createLink, linkInput } from "@/lib/smartlinks";
import { logApiError } from "@/lib/diagnostics";
export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const body = await jsonInput(request, 24000);
  if (body instanceof Response) return body;
  const data = linkInput(body.value, true);
  if (!data) return issue("Check the name, URLs, slug and status.", 400);
  try {
    const created = await createLink(data);
    return created
      ? Response.json(created, { status: 201 })
      : issue("That slug is already in use.", 409);
  } catch (error) {
    logApiError("admin.smartlinks.create", error);
    return issue("Could not create the Smartlink.", 503);
  }
}
