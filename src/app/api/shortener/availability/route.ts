import { getClientIp } from "@/lib/request-security";
import {
  allowSlugAvailability,
  getPublicShortenerTestRateLimitScope,
} from "@/lib/rate-limit";
import { getDatabase } from "@/lib/database";
import { publicAliasAvailable } from "@/lib/smartlinks";
import { isValidCustomAlias } from "@/lib/shortener-rules";
import { issue } from "@/lib/http";
import { logApiError } from "@/lib/diagnostics";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store, max-age=0" };
  try {
    const ip = getClientIp(request.headers);
    const testRateLimitScope = getPublicShortenerTestRateLimitScope(
      request.headers,
    );
    if (!(await allowSlugAvailability(getDatabase(), ip, testRateLimitScope)))
      return Response.json({ error: "Rate limit exceeded." }, { status: 429, headers });

    const alias = new URL(request.url).searchParams.get("slug") ?? "";
    if (!isValidCustomAlias(alias))
      return Response.json(
        { available: false, valid: false },
        { status: 200, headers },
      );

    const available = await publicAliasAvailable(alias);
    return Response.json({ available, valid: true }, { headers });
  } catch (error) {
    logApiError("public.shortener.availability", error);
    return issue("Availability could not be checked.", 503);
  }
}
