import { adminWrite, issue, jsonInput } from "@/lib/http";
import { getAdminSessionFromRequest, revokeOtherSessions } from "@/lib/admin-auth";
import { getDatabase } from "@/lib/database";
import { disableMfa, finishMfaSetup, mfaStatus, startMfaSetup } from "@/lib/admin-mfa";
import { logApiError } from "@/lib/diagnostics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getAdminSessionFromRequest(request);
  if (!session) return issue("Authentication required.", 401);
  try {
    return Response.json(await mfaStatus(session.email), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    logApiError("admin.security.mfa.get", error);
    return issue("Could not read authenticator status.", 503);
  }
}

export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const body = await jsonInput(request, 2_048);
  if (body instanceof Response) return body;
  const value = body.value;
  if (!value || typeof value !== "object" || Array.isArray(value))
    return issue("Invalid MFA request.", 400);
  const action = "action" in value ? value.action : null;
  const code =
    "code" in value && typeof value.code === "string" ? value.code.trim() : "";
  try {
    if (action === "setup") {
      const result = await startMfaSetup(auth.email);
      return Response.json(result, { headers: { "Cache-Control": "no-store" } });
    }
    if (action === "enable") {
      const codes = await finishMfaSetup(auth.email, code);
      await revokeOtherSessions(request, auth.email);
      await getDatabase()`INSERT INTO admin_audit_events(actor_email,action,metadata)
        VALUES (${auth.email}::text,'sessions_revoked','{"scope":"mfa_enable"}'::jsonb)`;
      return Response.json(
        { enabled: true, recoveryCodes: codes },
        {
          headers: { "Cache-Control": "no-store" },
        },
      );
    }
    if (action === "disable") {
      await disableMfa(auth.email, code);
      return Response.json(
        { enabled: false },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    return issue("Unknown MFA action.", 400);
  } catch (error) {
    logApiError(`admin.security.mfa.${String(action)}`, error);
    const message = error instanceof Error ? error.message : "";
    if (
      message === "Authenticator setup changed. Start setup again before enabling MFA."
    )
      return issue(message, 409);
    if (
      message === "Start authenticator setup first." ||
      message === "The authenticator code is incorrect." ||
      message === "Authenticator or recovery code is incorrect."
    ) {
      return issue(message, 400);
    }
    return issue("MFA service is temporarily unavailable.", 503);
  }
}
