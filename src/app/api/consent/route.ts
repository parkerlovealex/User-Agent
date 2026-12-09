import { NextResponse, type NextRequest } from "next/server";
import { readBoundedJson } from "@/lib/tool-dns";
import {
  CONSENT_COOKIE_NAME,
  CONSENT_COOKIE_VALUE,
  CONSENT_MAX_AGE,
  CONSENT_SIGNATURE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE,
  createConsentSignature,
  createSessionToken,
  isSameOrigin,
  shouldUseSecureCookies,
} from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ValidationResult = { status: number; message: string } | null;

function consentError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isValidConsentAction(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  if (!("action" in value) || !("version" in value)) return false;
  if (Object.keys(value).length !== 2) return false;
  return value.action === "agree" && value.version === CONSENT_COOKIE_VALUE;
}

async function validateConsentRequest(request: NextRequest): Promise<ValidationResult> {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  if (contentType?.toLowerCase() !== "application/json") {
    return { status: 415, message: "JSON content type is required." };
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 256) return { status: 400, message: "Invalid consent action." };

  try {
    return isValidConsentAction(await readBoundedJson(request, 256))
      ? null
      : { status: 400, message: "Invalid consent action." };
  } catch {
    return { status: 400, message: "Invalid consent action." };
  }
}

function createConsentResponse(request: Request) {
  const sessionToken = createSessionToken();
  const signature = createConsentSignature(sessionToken);
  const response = NextResponse.json({ accepted: true });
  const secure = shouldUseSecureCookies(request);
  const cookieOptions = {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: CONSENT_MAX_AGE,
  };
  response.cookies.set(CONSENT_COOKIE_NAME, CONSENT_COOKIE_VALUE, cookieOptions);
  response.cookies.set(CONSENT_SIGNATURE_COOKIE_NAME, signature, cookieOptions);
  response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
    ...cookieOptions,
    maxAge: SESSION_MAX_AGE,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return consentError("Request origin rejected.", 403);
  const validationError = await validateConsentRequest(request);
  if (validationError) {
    return consentError(validationError.message, validationError.status);
  }

  try {
    return createConsentResponse(request);
  } catch {
    return consentError("Consent storage is temporarily unavailable.", 503);
  }
}
