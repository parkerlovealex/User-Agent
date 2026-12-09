import { NextResponse, type NextRequest } from "next/server";
import { parseCollectionPayload } from "@/lib/collection-validation";
import type { CollectionPayload } from "@/lib/collection-types";
import {
  CONSENT_COOKIE_NAME,
  CONSENT_SIGNATURE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE,
  hasValidConsent,
  isSameOrigin,
  shouldUseSecureCookies,
} from "@/lib/request-security";
import {
  collectVisitor,
  CollectionError,
  readUnrecordedVisit,
} from "@/lib/visitor-collection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 10;

function errorResponse(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function hasJsonContentType(request: NextRequest): boolean {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  return contentType?.toLowerCase() === "application/json";
}

async function readPayload(request: NextRequest): Promise<CollectionPayload | null> {
  try {
    return await parseCollectionPayload(request);
  } catch {
    return null;
  }
}

function successResponse(
  result: Awaited<ReturnType<typeof collectVisitor>>,
  request: Request,
) {
  const response = NextResponse.json(result.result);
  response.cookies.set(SESSION_COOKIE_NAME, result.sessionToken, {
    httpOnly: true,
    secure: shouldUseSecureCookies(request),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function POST(request: NextRequest) {
  if (
    !hasValidConsent(
      request.cookies.get(CONSENT_COOKIE_NAME)?.value,
      request.cookies.get(CONSENT_SIGNATURE_COOKIE_NAME)?.value,
      request.cookies.get(SESSION_COOKIE_NAME)?.value,
    )
  ) {
    return errorResponse("Consent is required before collection.", 403);
  }
  if (!isSameOrigin(request)) return errorResponse("Request origin rejected.", 403);
  if (!hasJsonContentType(request)) {
    return errorResponse("JSON content type is required.", 415);
  }

  const payload = await readPayload(request);
  if (!payload) return errorResponse("Invalid collection payload.", 400);

  try {
    return successResponse(await collectVisitor(request, payload), request);
  } catch (error) {
    if (error instanceof CollectionError) {
      return errorResponse(error.message, error.status);
    }
    return NextResponse.json(await readUnrecordedVisit(request, payload), {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
