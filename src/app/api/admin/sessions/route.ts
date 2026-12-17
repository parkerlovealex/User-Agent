import { NextResponse } from "next/server";
import { adminWrite, issue, jsonInput } from "@/lib/http";
import {
  ADMIN_COOKIE_NAME,
  adminCookieOptions,
  getAdminSessionFromRequest,
  listAdminSessions,
  revokeAllAdminSessions,
  revokeOtherSessions,
  revokeSessionReference,
} from "@/lib/admin-auth";
import { getDatabase } from "@/lib/database";
import { logApiError } from "@/lib/diagnostics";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await getAdminSessionFromRequest(request);
  if (!auth) return issue("Authentication required.", 401);
  try {
    return Response.json(
      { sessions: await listAdminSessions(request, auth.email) },
      {
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch (error) {
    logApiError("admin.sessions.get", error);
    return issue("Could not list administrator sessions.", 503);
  }
}

export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const body = await jsonInput(request, 1_024);
  if (body instanceof Response) return body;
  const value = body.value;
  if (!value || typeof value !== "object" || Array.isArray(value))
    return issue("Invalid session action.", 400);
  const action = "action" in value ? value.action : null;
  try {
    if (
      action === "revoke" &&
      "sessionId" in value &&
      typeof value.sessionId === "string"
    ) {
      const revoked = await revokeSessionReference(value.sessionId, auth.email);
      if (!revoked) return issue("Session not found or already revoked.", 404);
      await getDatabase()`INSERT INTO admin_audit_events(actor_email,action,metadata)
        VALUES (${auth.email}::text,'session_revoked','{"scope":"single"}'::jsonb)`;
      return Response.json({ revoked: true });
    }
    if (action === "revoke_all") {
      const count = await revokeAllAdminSessions(auth.email);
      await getDatabase()`INSERT INTO admin_audit_events(actor_email,action,metadata)
        VALUES (${auth.email}::text,'sessions_revoked',jsonb_build_object('count',${count}::int))`;
      const response = NextResponse.json({ revoked: count, signedOut: true });
      response.cookies.set(ADMIN_COOKIE_NAME, "", {
        ...adminCookieOptions(request),
        maxAge: 0,
      });
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    return issue("Unknown session action.", 400);
  } catch (error) {
    logApiError("admin.sessions.post", error);
    return issue("Could not update administrator sessions.", 503);
  }
}

export async function DELETE(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  try {
    await revokeOtherSessions(request, auth.email);
    await getDatabase()`INSERT INTO admin_audit_events(actor_email,action,metadata)
      VALUES (${auth.email}::text,'sessions_revoked','{"scope":"others"}'::jsonb)`;
    return new Response(null, { status: 204 });
  } catch (error) {
    logApiError("admin.sessions.delete", error);
    return issue("Could not revoke sessions.", 503);
  }
}
