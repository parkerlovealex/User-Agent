import { adminWrite, issue } from "@/lib/http";
import {
  approveResearchCandidateField,
  rejectResearchCandidateField,
} from "@/lib/device-research";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id: rawId } = await params;
  const candidateId = Number(rawId);
  if (!Number.isSafeInteger(candidateId) || candidateId <= 0) {
    return issue("Invalid research candidate ID.", 400);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return issue("Invalid review request.", 400);
  }
  const field = String(form.get("field") ?? "");
  const decision = String(form.get("decision") ?? "");
  if (!/^[a-z_]{2,80}$/.test(field) || !["approve", "reject"].includes(decision)) {
    return issue("Select a valid field and review decision.", 400);
  }
  try {
    if (decision === "approve") {
      await approveResearchCandidateField(candidateId, field, auth.email);
    } else {
      await rejectResearchCandidateField(candidateId, field, auth.email);
    }
    return Response.redirect(
      new URL("/admin/catalog/research?reviewed=1", request.url),
      303,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Candidate review failed.";
    return issue(message.slice(0, 500), 409);
  }
}
