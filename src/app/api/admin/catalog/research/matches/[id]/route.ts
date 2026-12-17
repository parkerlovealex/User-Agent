import { adminWrite, issue } from "@/lib/http";
import { reviewDeviceSignalMatch } from "@/lib/device-research";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id: rawId } = await params;
  const matchId = Number(rawId);
  if (!Number.isSafeInteger(matchId) || matchId <= 0) {
    return issue("Invalid signal review ID.", 400);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return issue("Invalid review request.", 400);
  }
  const decision = String(form.get("decision") ?? "");
  if (decision !== "acknowledged" && decision !== "ignored") {
    return issue("Select a valid signal review decision.", 400);
  }
  try {
    await reviewDeviceSignalMatch(matchId, decision, auth.email);
    return Response.redirect(
      new URL("/admin/catalog/research?signal=reviewed", request.url),
      303,
    );
  } catch {
    return issue("Signal review item is no longer pending.", 409);
  }
}
