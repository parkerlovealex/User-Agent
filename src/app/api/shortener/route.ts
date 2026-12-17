import { getClientIp, isSameOrigin } from "@/lib/request-security";
import {
  allowPublicShortenerCreate,
  getPublicShortenerTestRateLimitScope,
} from "@/lib/rate-limit";
import { createPublicShortLink } from "@/lib/smartlinks";
import { getDatabase } from "@/lib/database";
import { getSiteUrl } from "@/lib/site-url";
import { issue, jsonInput } from "@/lib/http";
import { isObject, onlyKeys } from "@/lib/validation";
import { isValidCustomAlias } from "@/lib/shortener-shared";
import { validatePublicUniversalDestination, publicHttpsFallback } from "@/lib/universal-link-policy";
import { logApiError } from "@/lib/diagnostics";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  try {
    // Resolve the canonical origin before any database write. A missing or
    // malformed production NEXT_PUBLIC_SITE_URL must never create an orphaned
    // Smartlink and then fail while constructing the response URL.
    const siteUrl = getSiteUrl();
    const ip = getClientIp(request.headers);
    const testRateLimitScope = getPublicShortenerTestRateLimitScope(
      request.headers,
    );
    if (!(await allowPublicShortenerCreate(getDatabase(), ip, testRateLimitScope)))
      return issue("Creation limit reached. Please try again later.", 429);

    const body = await jsonInput(request, 12_000);
    if (body instanceof Response) return body;
    const value = body.value;
    if (
      !isObject(value) ||
      !onlyKeys(value, [
        "destination_url",
        "alias",
        "fallback_url",
        "template_id",
        "target_platform",
      ])
    )
      return issue("Enter a destination URL and an optional alias.", 400);

    const destination = value.destination_url;
    const alias = value.alias;
    const fallbackUrl = value.fallback_url;
    const templateId = value.template_id;
    const targetPlatform = value.target_platform;
    if (
      typeof destination !== "string" ||
      (alias !== undefined && typeof alias !== "string") ||
      (fallbackUrl !== undefined && typeof fallbackUrl !== "string") ||
      (templateId !== undefined && typeof templateId !== "string") ||
      (targetPlatform !== undefined && typeof targetPlatform !== "string")
    )
      return issue("Enter a destination URL and an optional alias.", 400);

    const inspected = validatePublicUniversalDestination(destination, templateId);
    if (!inspected)
      return issue("Unsupported or invalid destination. Use a reviewed public link format.", 400);
    if (fallbackUrl !== undefined && fallbackUrl !== "" && !publicHttpsFallback(fallbackUrl))
      return issue("Website fallback must be a valid public HTTPS URL.", 400);
    if (
      inspected.destinationType === "web" &&
      fallbackUrl &&
      inspected.templateId !== "whatsapp-in-app-browser"
    )
      return issue("A separate website fallback is only used for external app links.", 400);
    if (alias !== undefined && alias !== "" && !isValidCustomAlias(alias))
      return issue("Invalid short code.", 400);

    let created: Awaited<ReturnType<typeof createPublicShortLink>>;
    try {
      created = await createPublicShortLink(destination, alias, {
        fallbackUrl,
        templateId,
        targetPlatform,
      });
    } catch (error) {
      if (
        error instanceof Error &&
        [
          "Enter a supported public URL",
          "Invalid short code.",
          "Website fallback must",
          "A separate website fallback",
          "This URI has no enabled link template",
          "This link template is not enabled",
          "Choose a supported target platform",
          "Choose a platform supported by this link template",
        ].some((message) => error.message.startsWith(message))
      )
        return issue(error.message, 400);
      throw error;
    }
    if (!created) return issue("That alias is not available. Choose another.", 409);
    const shortUrl = new URL(`/${created.slug}`, siteUrl).href;
    return Response.json(
      {
        slug: created.slug,
        shortUrl,
        destinationType: inspected.destinationType,
        requiresUserGesture: inspected.requiresUserGesture,
        autoLaunchAfterNotice: inspected.autoLaunchAfterNotice === true,
        templateId: inspected.templateId,
      },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    logApiError("public.shortener.create", error);
    if (error instanceof Error && error.message.includes("NEXT_PUBLIC_SITE_URL")) {
      return issue(
        "Short-link creation is not configured. Set NEXT_PUBLIC_SITE_URL to the canonical production HTTPS origin.",
        503,
      );
    }
    if (error instanceof Error && error.message.includes("RATE_LIMIT_SECRET")) {
      return issue("Short-link creation is not configured. Set a valid RATE_LIMIT_SECRET.", 503);
    }
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? error.code
        : undefined;
    if (typeof code === "string" && ["42P01", "42703", "42883", "23503"].includes(code)) {
      return issue(
        "The Smartlink database schema is out of date. Apply pending migrations with npm run db:migrate.",
        503,
      );
    }
    return issue("The short URL could not be created. Please try again.", 503);
  }
}
