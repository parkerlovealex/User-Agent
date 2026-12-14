import { adminWrite, issue } from "@/lib/http";
import { revokeOtherSessions } from "@/lib/admin-auth";
export async function DELETE(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  try {
    await revokeOtherSessions(request, auth.email);
    return new Response(null, { status: 204 });
  } catch {
    return issue("Could not revoke sessions.", 503);
  }
}
