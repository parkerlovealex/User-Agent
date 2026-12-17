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
import {
  validatePublicUniversalDestination,
  publicHttpsFallback,
} from "@/lib/universal-link-policy";
import { logApiError } from "@/lib/diagnostics";
import {
  detectAppLink,
  getAppContentTypes,
  getContentTypeLabel,
  isTemplateCompatibleWithApp,
  normalizeDetectedTemplateId,
} from "@/lib/app-link-detection.mjs";
import { expandKnownShortLink } from "@/lib/short-link-expansion.mjs";
import {
  appNameForDestination,
  contentTypeLabelForDestination,
} from "@/lib/universal-links";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  try {
    // Resolve the canonical origin before any database write. A missing or
    // malformed production NEXT_PUBLIC_SITE_URL must never create an orphaned
    // Smartlink and then fail while constructing the response URL.
    const siteUrl = getSiteUrl();
    const ip = getClientIp(request.headers);
    const testRateLimitScope = getPublicShortenerTestRateLimitScope(request.headers);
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
        "app_link_content_type",
      ])
    )
      return issue("Enter a destination URL and an optional alias.", 400);

    const destination = value.destination_url;
    const alias = value.alias;
    const fallbackUrl = value.fallback_url;
    const templateId = value.template_id;
    const targetPlatform = value.target_platform;
    const appLinkContentType = value.app_link_content_type;
    if (
      typeof destination !== "string" ||
      (alias !== undefined && typeof alias !== "string") ||
      (fallbackUrl !== undefined && typeof fallbackUrl !== "string") ||
      (templateId !== undefined && typeof templateId !== "string") ||
      (targetPlatform !== undefined && typeof targetPlatform !== "string") ||
      (appLinkContentType !== undefined && typeof appLinkContentType !== "string")
    )
      return issue("Enter a destination URL and an optional alias.", 400);

    const inputScheme = /^([a-z][a-z0-9+.-]*):/i
      .exec(destination.trim())?.[1]
      ?.toLowerCase();
    const isWebInput =
      !inputScheme || inputScheme === "http" || inputScheme === "https";
    const requestedTemplate =
      typeof templateId === "string" && templateId
        ? normalizeDetectedTemplateId(templateId)
        : null;
    let detected: ReturnType<typeof detectAppLink> = null;
    let expansionNotice: string | null = null;
    let inspected: ReturnType<typeof validatePublicUniversalDestination>;
    if (isWebInput) {
      const expansion = await expandKnownShortLink(destination);
      if (!expansion.url)
        return issue(
          "Unsupported or invalid destination. Use a public HTTP or HTTPS link.",
          400,
        );
      detected = detectAppLink(expansion.url);
      if (!detected)
        return issue(
          "Unsupported or invalid destination. Use a public HTTP or HTTPS link.",
          400,
        );
      expansionNotice = expansion.notice;
      if (
        requestedTemplate &&
        requestedTemplate !== "website" &&
        (!detected.appId ||
          !isTemplateCompatibleWithApp(requestedTemplate, detected.appId))
      )
        return issue(
          "The selected app/content type does not match this link host.",
          400,
        );
      inspected = validatePublicUniversalDestination(
        detected.canonicalUrl,
        requestedTemplate,
      );
    } else {
      // Preserve reviewed legacy handlers (email, phone, messaging and Android intents).
      // The paste-and-detect UI itself accepts canonical HTTPS links only.
      inspected = validatePublicUniversalDestination(destination, requestedTemplate);
    }
    if (!inspected)
      return issue(
        "Unsupported or invalid destination. Use a reviewed public link format.",
        400,
      );
    let appLinkMetadata: {
      appId: string;
      contentTypeId: string;
      contentId: string | null;
    } | null = null;
    if (
      isWebInput &&
      detected?.recognized &&
      detected.appId &&
      requestedTemplate !== "website"
    ) {
      const contentOptions = getAppContentTypes(detected.appId);
      const selectedType =
        typeof appLinkContentType === "string"
          ? appLinkContentType
          : detected.contentTypeId;
      if (
        selectedType !== "unknown" &&
        !contentOptions.some((item) => item.id === selectedType)
      )
        return issue("The selected content type is not available for this app.", 400);
      const selectedOption = contentOptions.find((item) => item.id === selectedType);
      if (
        requestedTemplate &&
        requestedTemplate !== "website" &&
        selectedOption &&
        selectedOption.templateId !== requestedTemplate
      )
        return issue(
          "The selected content type does not match the selected app route.",
          400,
        );
      appLinkMetadata = {
        appId: detected.appId,
        contentTypeId: selectedType,
        contentId: detected.contentId,
      };
    }
    if (
      fallbackUrl !== undefined &&
      fallbackUrl !== "" &&
      !publicHttpsFallback(fallbackUrl)
    )
      return issue("Website fallback must be a valid public HTTPS URL.", 400);
    if (
      inspected.destinationType === "web" &&
      fallbackUrl &&
      !["whatsapp-share-link", "whatsapp-in-app-browser"].includes(
        inspected.templateId ?? "",
      )
    )
      return issue(
        "A separate website fallback is only used for external app links.",
        400,
      );
    if (alias !== undefined && alias !== "" && !isValidCustomAlias(alias))
      return issue("Invalid short code.", 400);

    let created: Awaited<ReturnType<typeof createPublicShortLink>>;
    try {
      created = await createPublicShortLink(inspected.destination, alias, {
        fallbackUrl,
        templateId,
        targetPlatform,
        appLinkMetadata,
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
        hasAppRoute: inspected.hasAppRoute === true,
        templateId: inspected.templateId,
        appName: appLinkMetadata
          ? (detected?.appName ??
            appNameForDestination(inspected.destination, inspected.templateId))
          : inspected.hasAppRoute
            ? appNameForDestination(inspected.destination, inspected.templateId)
            : "Website",
        contentType: appLinkMetadata
          ? getContentTypeLabel(appLinkMetadata.appId, appLinkMetadata.contentTypeId)
          : inspected.hasAppRoute
            ? (detected?.contentType ??
              contentTypeLabelForDestination(
                inspected.destination,
                inspected.templateId,
              ))
            : "Web page",
        canonicalUrl:
          inspected.destinationType === "web"
            ? inspected.destination
            : (publicHttpsFallback(fallbackUrl) ?? ""),
        expansionNotice,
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
      return issue(
        "Short-link creation is not configured. Set a valid RATE_LIMIT_SECRET.",
        503,
      );
    }
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? error.code
        : undefined;
    if (
      typeof code === "string" &&
      ["42P01", "42703", "42883", "23503"].includes(code)
    ) {
      return issue(
        "The Smartlink database schema is out of date. Apply pending migrations with npm run db:migrate.",
        503,
      );
    }
    return issue("The short URL could not be created. Please try again.", 503);
  }
}
