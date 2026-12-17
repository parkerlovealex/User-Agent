import {
  isSameOrigin,
  getClientIp,
  shouldUseSecureCookies,
} from "@/lib/request-security";
import { getDatabase } from "@/lib/database";
import { allowLinkPasswordAttempt } from "@/lib/rate-limit";
import {
  createPasswordGateToken,
  LINK_PASSWORD_COOKIE,
  linkPasswordGateMaxAge,
  verifyLinkPassword,
} from "@/lib/link-password";
import { issue, jsonInput } from "@/lib/http";
import { isObject, onlyKeys } from "@/lib/validation";
import { logApiError } from "@/lib/diagnostics";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  const body = await jsonInput(request, 2048);
  if (body instanceof Response) return body;
  const value = body.value;
  if (
    !isObject(value) ||
    !onlyKeys(value, ["slug", "password"]) ||
    typeof value.slug !== "string" ||
    !/^[A-Za-z0-9_-]{1,32}$/.test(value.slug) ||
    typeof value.password !== "string" ||
    value.password.length < 1 ||
    value.password.length > 128
  )
    return issue("Enter the link password.", 400);
  try {
    const rows = await getDatabase().query(
      `SELECT id,link_revision,password_hash FROM smartlinks
       WHERE canonical_slug=lower($1::text) AND status='active' AND archived_at IS NULL AND deleted_at IS NULL`,
      [value.slug],
    );
    const row = rows[0] as
      { id: string; link_revision: number; password_hash: string | null } | undefined;
    if (!row?.password_hash)
      return issue("This password-protected link is unavailable.", 404);
    if (
      !(await allowLinkPasswordAttempt(
        getDatabase(),
        getClientIp(request.headers),
        row.id,
      ))
    )
      return issue("Too many attempts. Try again later.", 429);
    if (!(await verifyLinkPassword(value.password, row.password_hash)))
      return issue("Incorrect password.", 401);
    const token = createPasswordGateToken(row.id, Number(row.link_revision));
    const secure = shouldUseSecureCookies(request) ? "; Secure" : "";
    return Response.json(
      { ok: true },
      {
        headers: {
          "Cache-Control": "private, no-store",
          "Set-Cookie": `${LINK_PASSWORD_COOKIE}=${token}; Path=/; Max-Age=${linkPasswordGateMaxAge}; HttpOnly; SameSite=Lax${secure}`,
        },
      },
    );
  } catch (error) {
    logApiError("shortlink.password.post", error);
    return issue("Password verification is temporarily unavailable.", 503);
  }
}
