import { isSameOrigin, getClientIp } from "@/lib/request-security";
import {
  activePolicy,
  recordQrCompletedVisit,
  recordRejection,
  saveClick,
} from "@/lib/collection";
import { verifyOpening } from "@/lib/opening";
import { issue, jsonInput } from "@/lib/http";
import { isObject } from "@/lib/validation";
import { normalizeObservations } from "@/lib/collection-validation";
import { allowCollectionRequest } from "@/lib/rate-limit";
import { getDatabase } from "@/lib/database";
import { logApiError } from "@/lib/diagnostics";
import { publicExternalLandingTarget } from "@/lib/smartlinks";

function headersWithinLimits(headers: Headers) {
  for (const [name, value] of headers) {
    if (name === "user-agent" && value.length > 8192) return false;
    if (
      (name.startsWith("sec-ch-ua") ||
        [
          "accept-language",
          "sec-ch-device-memory",
          "device-memory",
          "sec-ch-dpr",
          "dpr",
          "sec-ch-viewport-width",
          "viewport-width",
          "sec-ch-width",
          "width",
        ].includes(name)) &&
      value.length > 2048
    )
      return false;
  }
  return true;
}
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  try {
    const ip = getClientIp(request.headers);
    if (!(await allowCollectionRequest(getDatabase(), ip)))
      return issue("Collection rate exceeded.", 429);
    const grant = verifyOpening(request.headers.get("x-smartlink-consent"), "accepted");
    if (!grant) {
      await recordRejection("invalid_token");
      return issue("This opening is not valid or has expired.", 403);
    }
    const policy = await activePolicy(grant);
    if (!policy) return issue("Collection is unavailable for this opening.", 409);
    if (!policy.pending) {
      await recordRejection("invalid_token");
      return issue("This opening has already been used.", 409);
    }
    const input = await jsonInput(request, 32768);
    if (input instanceof Response) {
      await recordRejection("invalid_payload", grant);
      return input;
    }
    const data = normalizeObservations(input.value);
    if (!isObject(input.value) || !data || !headersWithinLimits(request.headers)) {
      await recordRejection("invalid_payload", grant);
      return issue("Invalid device fields.", 400);
    }
    const destination = await saveClick(
      grant,
      policy,
      request.headers,
      data,
      input.value,
      ip,
    );
    if (!destination) return issue("This visit could not be processed.", 409);
    const redirect = await publicExternalLandingTarget(
      grant.link,
      grant.linkRevision,
      destination,
      request.url,
    );
    if (!redirect) return issue("This destination is no longer available.", 404);
    if (request.headers.get("x-smartlink-qr") === "1") {
      await recordQrCompletedVisit(grant.link).catch((error) => {
        logApiError("collection.qr-attribution", error);
        return false;
      });
    }
    return Response.json(
      { redirect },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    logApiError("collection.post", error);
    return issue("Collection is unavailable.", 503);
  }
}
