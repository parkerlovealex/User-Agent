import { adminWrite, issue, jsonInput } from "@/lib/http";
import { updateSettings, settingsInput } from "@/lib/smartlinks";
import { logApiError } from "@/lib/diagnostics";
export async function PATCH(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const body = await jsonInput(request, 4096);
  if (body instanceof Response) return body;
  const data = settingsInput(body.value);
  if (!data) return issue("Invalid collection settings.", 400);
  try {
    await updateSettings(data);
    return new Response(null, { status: 204 });
  } catch (error) {
    logApiError("admin.settings.patch", error);
    return issue("Could not save settings.", 503);
  }
}
