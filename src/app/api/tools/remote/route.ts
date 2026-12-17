import { getClientIp, hashRateLimitKey, isSameOrigin } from "@/lib/request-security";
import { getDatabase } from "@/lib/database";
import { issue, jsonInput } from "@/lib/http";
import {
  fetchPublicUrl,
  checkPublicCertificate,
  extractOpenGraph,
  parsePublicHttpUrl,
  assertRobotsAllows,
} from "@/lib/safe-remote-url";
import { classifyDestination } from "@/lib/security-policy";
import { logApiError } from "@/lib/diagnostics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

const modes = new Set(["expand", "redirects", "broken", "open-graph", "ssl", "safety"]);

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  const ip = getClientIp(request.headers) ?? "unknown";
  try {
    const key = hashRateLimitKey(`public-remote-url-tools:${ip}`);
    const allowed = await getDatabase()`
      INSERT INTO rate_limit_buckets(bucket_key_hash,window_start,request_count,expires_at)
      VALUES (${key},date_trunc('minute',now()),1,date_trunc('minute',now())+interval '2 minutes')
      ON CONFLICT(bucket_key_hash,window_start)
      DO UPDATE SET request_count=rate_limit_buckets.request_count+1
      RETURNING request_count
    `;
    if (Number(allowed[0]?.request_count) > 8)
      return issue("Remote URL tool limit reached. Try again later.", 429);
  } catch (error) {
    logApiError("public.remote.rate-limit", error);
    return issue("Remote URL tools are temporarily unavailable.", 503);
  }

  const body = await jsonInput(request, 4_096);
  if (body instanceof Response) return body;
  const value = body.value;
  if (!value || typeof value !== "object" || Array.isArray(value))
    return issue("Invalid tool request.", 400);
  const mode = "mode" in value ? value.mode : null;
  const rawUrl = "url" in value ? value.url : null;
  if (typeof mode !== "string" || !modes.has(mode) || typeof rawUrl !== "string")
    return issue("Choose a supported remote URL tool and enter a URL.", 400);

  try {
    const url = parsePublicHttpUrl(rawUrl.trim());
    if (mode === "safety") {
      const result = await classifyDestination(url.href);
      return Response.json(
        {
          classification: result.classification,
          provider: result.provider,
          checkedAt: new Date().toISOString(),
          explanation: result.explanation,
          confidence: null,
          disclaimer:
            "No external reputation provider is configured. Unknown does not mean safe.",
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (mode === "ssl") {
      const certificate = await checkPublicCertificate(url.href);
      const validDates =
        certificate.validFrom &&
        certificate.validTo &&
        new Date(certificate.validFrom).getTime() <= Date.now() &&
        new Date(certificate.validTo).getTime() > Date.now();
      return Response.json(
        {
          ...certificate,
          currentlyValid: Boolean(
            validDates && certificate.hostnameMatch && certificate.chainAuthorized,
          ),
          checkedAt: new Date().toISOString(),
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const result = await fetchPublicUrl(url.href, {
      maxRedirects: 5,
      maxBytes: mode === "open-graph" ? 512 * 1024 : 32 * 1024,
      maxTotalDurationMs: mode === "open-graph" ? 10_000 : 12_000,
      ...(mode === "open-graph"
        ? { beforeHop: (target: URL) => assertRobotsAllows(target.href) }
        : {}),
    });
    if (mode === "open-graph") {
      if (
        !result.contentType?.toLowerCase().includes("text/html") &&
        !result.contentType?.toLowerCase().includes("application/xhtml+xml")
      ) {
        return issue("The final response is not an HTML page.", 415);
      }
      const metadata = extractOpenGraph(result.body.toString("utf8"));
      return Response.json(
        {
          initialUrl: result.initialUrl,
          finalUrl: result.finalUrl,
          status: result.status,
          contentType: result.contentType,
          metadata,
          checkedAt: new Date().toISOString(),
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    return Response.json(
      {
        initialUrl: result.initialUrl,
        finalUrl: result.finalUrl,
        status: result.status,
        redirects: result.redirects,
        redirectCount: Math.max(0, result.redirects.length - 1),
        reachable: result.status >= 200 && result.status < 400,
        checkedAt: new Date().toISOString(),
        responseTimeMs: result.durationMs,
        ...(mode === "broken"
          ? {
              explanation:
                result.status >= 400
                  ? `The destination returned HTTP ${result.status}.`
                  : "The destination responded to a bounded GET request.",
            }
          : {}),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return issue(
      error instanceof Error ? error.message : "The remote URL could not be checked.",
      400,
    );
  }
}
