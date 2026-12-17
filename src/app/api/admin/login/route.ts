import { NextResponse, type NextRequest } from "next/server";
import { readBoundedJson } from "@/lib/request-body";
import {
  ADMIN_COOKIE_NAME,
  adminCookieOptions,
  createAdminSession,
  isAdminConfigurationReady,
  verifyAdminCredentials,
  revokeAdminSessionToken,
} from "@/lib/admin-auth";
import { isMfaLockedOut, mfaStatus, verifyAdminSecondFactor } from "@/lib/admin-mfa";
import { notifySecurity } from "@/lib/security-notifications";
import { getDatabase } from "@/lib/database";
import { getClientIp, isSameOrigin } from "@/lib/request-security";
import { adminLoginRateLimitNamespace, allowAdminLoginAttempt } from "@/lib/rate-limit";
import { writeAdminAudit } from "@/lib/admin-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function responseError(message: string, status: number, testRateLimitNamespace = "") {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(testRateLimitNamespace
          ? { "x-smartlink-test-login-rate-limit-scope": testRateLimitNamespace }
          : {}),
      },
    },
  );
}

async function readCredentials(request: NextRequest) {
  if (
    request.headers.get("content-type")?.split(";")[0].toLowerCase() !==
    "application/json"
  )
    return null;
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > 2048) return null;
  const value = await readBoundedJson(request, 2048);
  if (typeof value !== "object" || value === null) return null;
  if (!("email" in value) || !("password" in value) || !("website" in value))
    return null;
  const keys = Object.keys(value);
  if (keys.some((key) => !["email", "password", "website", "otp"].includes(key)))
    return null;
  if (typeof value.email !== "string" || typeof value.password !== "string")
    return null;
  if (typeof value.website !== "string" || value.website.length > 0) return null;
  const otp = "otp" in value ? value.otp : undefined;
  if (otp !== undefined && (typeof otp !== "string" || otp.length > 32)) return null;
  if (value.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email))
    return null;
  if (value.password.length < 16 || value.password.length > 256) return null;
  return {
    email: value.email,
    password: value.password,
    otp: typeof otp === "string" ? otp.trim() : "",
  };
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return responseError("Request origin rejected.", 403);
  let credentials: Awaited<ReturnType<typeof readCredentials>>;
  try {
    credentials = await readCredentials(request);
  } catch {
    credentials = null;
  }
  if (!credentials) return responseError("Enter a valid email and password.", 400);
  if (!isAdminConfigurationReady()) {
    return responseError("Admin credentials are not configured securely.", 503);
  }

  let issuedToken: string | null = null;
  try {
    const sql = getDatabase();
    const testRateLimitNamespace = adminLoginRateLimitNamespace();
    const testLoginScope =
      process.env.SMARTLINK_TEST_MODE === "1"
        ? (request.headers.get("x-smartlink-test-login-scope") ?? undefined)
        : undefined;
    const allowed = await allowAdminLoginAttempt(
      sql,
      getClientIp(request.headers),
      credentials.email,
      testLoginScope,
    );
    if (!allowed)
      return responseError(
        "Too many login attempts. Please wait before retrying.",
        429,
        testRateLimitNamespace,
      );

    if (!verifyAdminCredentials(credentials.email, credentials.password)) {
      await writeAdminAudit(
        process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? "admin",
        "login_failure",
      );
      await notifySecurity("Administrator login failed", "warning");
      return responseError("Email or password is incorrect.", 401);
    }

    const mfa = await mfaStatus(credentials.email);
    if (
      mfa.enabled &&
      !(await verifyAdminSecondFactor(credentials.email, credentials.otp))
    ) {
      await writeAdminAudit(credentials.email.trim().toLowerCase(), "login_failure");
      await notifySecurity(
        (await isMfaLockedOut(credentials.email))
          ? "Repeated administrator authentication failures"
          : "Administrator login failed",
        "warning",
      );
      return responseError(
        "Authenticator code or unused recovery code is required.",
        401,
      );
    }

    issuedToken = await createAdminSession(request);
    await writeAdminAudit(credentials.email.trim().toLowerCase(), "login_success");
    await notifySecurity("Administrator login succeeded", "info");
    const response = NextResponse.json({ authenticated: true });
    if (testRateLimitNamespace) {
      response.headers.set(
        "x-smartlink-test-login-rate-limit-scope",
        testRateLimitNamespace,
      );
    }
    response.cookies.set(ADMIN_COOKIE_NAME, issuedToken, adminCookieOptions(request));
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    if (issuedToken) await revokeAdminSessionToken(issuedToken).catch(() => undefined);
    return responseError("Admin sign-in is temporarily unavailable.", 503);
  }
}
