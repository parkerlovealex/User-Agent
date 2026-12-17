import { getClientIp, isSameOrigin } from "@/lib/request-security";
import { getDatabase } from "@/lib/database";
import {
  allowPublicLinkDetection,
  getPublicShortenerTestRateLimitScope,
} from "@/lib/rate-limit";
import { issue, jsonInput } from "@/lib/http";
import { isObject, onlyKeys } from "@/lib/validation";
import { detectAppLink } from "@/lib/app-link-detection.mjs";
import { expandKnownShortLink } from "@/lib/short-link-expansion.mjs";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  const scope = getPublicShortenerTestRateLimitScope(request.headers);
  if (
    !(await allowPublicLinkDetection(
      getDatabase(),
      getClientIp(request.headers),
      scope,
    ))
  )
    return issue("Link detection limit reached. Please try again later.", 429);
  const input = await jsonInput(request, 6000);
  if (input instanceof Response) return input;
  if (
    !isObject(input.value) ||
    !onlyKeys(input.value, ["url"]) ||
    typeof input.value.url !== "string" ||
    input.value.url.length > 4096
  ) {
    return issue("Paste a valid HTTP or HTTPS link.", 400);
  }
  const expansion = await expandKnownShortLink(input.value.url);
  if (!expansion.url)
    return issue(expansion.notice ?? "Paste a valid public HTTP or HTTPS link.", 400);
  const detected = detectAppLink(expansion.url);
  if (!detected) return issue("Paste a valid public HTTP or HTTPS link.", 400);
  return Response.json(
    {
      recognized: detected.recognized,
      appId: detected.appId,
      appName: detected.appName,
      contentTypeId: detected.contentTypeId,
      contentType: detected.contentType,
      contentId: detected.contentId,
      templateId: detected.templateId,
      canonicalUrl: detected.canonicalUrl,
      supportedContentTypes: detected.supportedContentTypes.map(
        ({ id, label, templateId }) => ({ id, label, templateId }),
      ),
      expanded: expansion.expanded,
      expansionHops: expansion.hops,
      expansionNotice: expansion.notice,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
