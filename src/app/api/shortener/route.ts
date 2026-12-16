import { getClientIp, isSameOrigin } from "@/lib/request-security";
import { allowPublicShortenerCreate } from "@/lib/rate-limit";
import { createPublicShortLink } from "@/lib/smartlinks";
import { getDatabase } from "@/lib/database";
import { getSiteUrl } from "@/lib/site-url";
import { issue, jsonInput } from "@/lib/http";
import { isObject, onlyKeys } from "@/lib/validation";
import { isValidCustomAlias } from "@/lib/shortener-shared";
import { publicDestinationUrl } from "@/lib/shortener-rules";
import { logApiError } from "@/lib/diagnostics";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  try {
    const ip = getClientIp(request.headers);
    if (!(await allowPublicShortenerCreate(getDatabase(), ip)))
      return issue("Creation limit reached. Please try again later.", 429);

    const body = await jsonInput(request, 4096);
    if (body instanceof Response) return body;
    const value = body.value;
    if (!isObject(value) || !onlyKeys(value, ["destination_url", "alias"]))
      return issue("Enter a destination URL and an optional alias.", 400);

    const destination = value.destination_url;
    const alias = value.alias;
    if (
      typeof destination !== "string" ||
      (alias !== undefined && typeof alias !== "string")
    )
      return issue("Enter a destination URL and an optional alias.", 400);

    if (!publicDestinationUrl(destination))
      return issue("Enter a valid public HTTP or HTTPS destination.", 400);
    if (alias !== undefined && alias !== "" && !isValidCustomAlias(alias))
      return issue(
        "Choose an alias with 4–7 letters or numbers. Reserved paths cannot be used.",
        400,
      );

    const created = await createPublicShortLink(destination, alias);
    if (!created) return issue("That alias is not available. Choose another.", 409);
    const shortUrl = new URL(`/${created.slug}`, getSiteUrl()).href;
    return Response.json(
      { slug: created.slug, shortUrl },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    logApiError("public.shortener.create", error);
    return issue("The short URL could not be created. Please try again.", 503);
  }
}
