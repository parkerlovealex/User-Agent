import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  adminCookieOptions,
  getAdminSessionFromRequest,
  revokeAdminSession,
} from "@/lib/admin-auth";
import { writeAdminAudit } from "@/lib/admin-data";
import { isSameOrigin } from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Request origin rejected." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  const session = await getAdminSessionFromRequest(request);
  if (!session)
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  try {
    await revokeAdminSession(request);
  } catch {
    return NextResponse.json(
      { error: "Sign-out could not be confirmed. Please retry." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  const response = NextResponse.json({ signedOut: true });
  response.cookies.set(ADMIN_COOKIE_NAME, "", {
    ...adminCookieOptions(request),
    maxAge: 0,
  });
  response.headers.set("Cache-Control", "no-store");

  await writeAdminAudit(session.email, "logout").catch(() => undefined);
  return response;
}
