import { getClientIp, hashRateLimitKey, isSameOrigin } from "@/lib/request-security";
import {
  allowAbuseReport,
  getPublicShortenerTestRateLimitScope,
} from "@/lib/rate-limit";
import { createAbuseReport } from "@/lib/smartlinks";
import { getDatabase } from "@/lib/database";
import { issue, jsonInput } from "@/lib/http";
import { isObject, onlyKeys } from "@/lib/validation";
import { isValidCustomAlias } from "@/lib/shortener-rules";
import { notifySecurity } from "@/lib/security-notifications";
import { logApiError } from "@/lib/diagnostics";

const reasons = new Set(["spam", "malware", "phishing", "impersonation", "other"]);

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  try {
    const ip = getClientIp(request.headers);
    const testRateLimitScope = getPublicShortenerTestRateLimitScope(
      request.headers,
    );
    if (!(await allowAbuseReport(getDatabase(), ip, testRateLimitScope)))
      return issue("Report limit reached. Please try again later.", 429);

    const body = await jsonInput(request, 2048);
    if (body instanceof Response) return body;
    const value = body.value;
    if (!isObject(value) || !onlyKeys(value, ["slug", "reason", "details"]))
      return issue("Check the report details and try again.", 400);

    const slug = value.slug;
    const reason = value.reason;
    const detailsInput = value.details;
    if (
      !isValidCustomAlias(slug) ||
      typeof reason !== "string" ||
      !reasons.has(reason) ||
      (detailsInput !== undefined && typeof detailsInput !== "string")
    )
      return issue("Check the report details and try again.", 400);

    const details = typeof detailsInput === "string" ? detailsInput.trim() : "";
    if (details.length > 500 || /[\p{Cc}\p{Cs}]/u.test(details))
      return issue("Report details must be 500 characters or fewer.", 400);

    const reporterHash = ip ? hashRateLimitKey(`abuse-report:${ip}`) : null;
    const created = await createAbuseReport(
      slug,
      reason as "spam" | "malware" | "phishing" | "impersonation" | "other",
      details,
      reporterHash,
    );
    if (!created) return issue("This link cannot accept reports.", 404);
    await notifySecurity("New abuse report received", "warning");
    return Response.json(
      { submitted: true },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    logApiError("public.shortener.report", error);
    return issue("The report could not be submitted.", 503);
  }
}
