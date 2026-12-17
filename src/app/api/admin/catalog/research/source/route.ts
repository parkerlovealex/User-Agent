import { adminWrite, issue } from "@/lib/http";
import { setDeviceResearchSourceEnabled } from "@/lib/device-research";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return issue("Invalid source request.", 400);
  }
  const sourceKey = String(form.get("source_key") ?? "");
  const enabledValue = String(form.get("enabled") ?? "");
  if (enabledValue !== "true" && enabledValue !== "false") {
    return issue("Invalid source state.", 400);
  }
  try {
    await setDeviceResearchSourceEnabled(
      sourceKey,
      enabledValue === "true",
      auth.email,
    );
    return Response.redirect(
      new URL("/admin/catalog/research?source=updated", request.url),
      303,
    );
  } catch {
    return issue(
      "Source state could not be changed. Check robots policy and source status.",
      409,
    );
  }
}
