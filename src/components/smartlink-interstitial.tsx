import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { headers, cookies } from "next/headers";
import {
  publicExternalLandingTarget,
  resolveActiveLink,
  type OpeningResolution,
} from "@/lib/smartlinks";
import { newOpening } from "@/lib/opening";
import { OpeningNotice } from "@/components/opening-notice";
import { PasswordGate } from "@/components/password-gate";
import { verifyPasswordGateToken, LINK_PASSWORD_COOKIE } from "@/lib/link-password";
import { Brand } from "@/components/brand";
import Link from "next/link";
import { getDatabase } from "@/lib/database";
import { getSiteUrl } from "@/lib/site-url";
import { validatePublicUniversalDestination } from "@/lib/universal-link-policy";
import {
  appNameForDestination,
  contentTypeLabelForDestination,
  inspectUniversalDestination,
} from "@/lib/universal-links";
import {
  buildAndroidIntentUrl,
  buildIosRoute,
  detectAppLink,
  getAppIdForTemplate,
  getAppDisplayName,
  getContentTypeLabel,
  ownerSafeDestination,
} from "@/lib/app-link-detection.mjs";

export async function SmartlinkInterstitial({
  slug,
  publicOnly = false,
  qrOrigin = false,
  initialResolution,
}: {
  slug: string;
  publicOnly?: boolean;
  qrOrigin?: boolean;
  initialResolution?: OpeningResolution;
}) {
  const source = publicOnly ? "public_shortener" : undefined;
  let resolution =
    initialResolution ?? (await resolveActiveLink(slug, source, false, false));
  if (qrOrigin) {
    const qrRows = await getDatabase().query(
      `SELECT s.qr_enabled,q.design->>'expiresAt' AS expires_at,
              statement_timestamp()::text AS checked_at
       FROM smartlinks s LEFT JOIN smartlink_qr_designs q ON q.smartlink_id=s.id
       WHERE s.slug=$1 AND ($2::text IS NULL OR s.source=$2)
       LIMIT 1`,
      [slug, source ?? null],
    );
    if (qrRows[0]?.qr_enabled === false) {
      return (
        <main id="main" className="public-page opening-page">
          <section className="panel opening-panel">
            <Brand />
            <h1>QR code unavailable</h1>
            <p>The owner has disabled this QR code.</p>
          </section>
        </main>
      );
    }
    const qrExpiry = qrRows[0]?.expires_at;
    const checkedAt = qrRows[0]?.checked_at;
    const qrExpiryMs = typeof qrExpiry === "string" ? Date.parse(qrExpiry) : Number.NaN;
    const checkedAtMs =
      typeof checkedAt === "string" ? Date.parse(checkedAt) : Number.NaN;
    if (
      Number.isFinite(qrExpiryMs) &&
      Number.isFinite(checkedAtMs) &&
      qrExpiryMs <= checkedAtMs
    ) {
      return (
        <main id="main" className="public-page opening-page">
          <section className="panel opening-panel">
            <Brand />
            <h1>QR code expired</h1>
            <p>This QR code is no longer active. Ask the owner for an updated code.</p>
            <p className="small muted">
              The underlying short URL has not been disabled.
            </p>
            <Link href="/">Go to homepage</Link>
          </section>
        </main>
      );
    }
  }
  if (resolution.kind === "password_required") {
    const cookieStore = await cookies();
    const token = cookieStore.get(LINK_PASSWORD_COOKIE)?.value;
    if (verifyPasswordGateToken(token, resolution.linkId, resolution.linkRevision))
      resolution = await resolveActiveLink(slug, source, true, false);
  }

  if (resolution.kind === "unavailable") notFound();
  if (resolution.kind === "password_required") {
    return (
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel">
          <Brand />
          <h1>Password required</h1>
          <PasswordGate slug={slug} />
          <p className="small muted">
            <Link href="/privacy">Privacy Policy</Link>
          </p>
        </section>
      </main>
    );
  }
  if (resolution.kind === "expired") {
    if (resolution.destination) redirect(resolution.destination as Route);
    return (
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel">
          <Brand />
          <h1>Link expired</h1>
          <p>{resolution.message || "This link has expired."}</p>
          <Link href="/">Go to homepage</Link>
        </section>
      </main>
    );
  }
  if (resolution.kind === "scheduled") {
    return (
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel">
          <Brand />
          <h1>Link not active yet</h1>
          <p>
            This link is scheduled to become available at{" "}
            {resolution.startsAt.toLocaleString(undefined, {
              timeZone: resolution.timezone,
            })}
            .
          </p>
          <Link href="/">Go to homepage</Link>
        </section>
      </main>
    );
  }
  if (resolution.kind === "limited") {
    if (resolution.destination) redirect(resolution.destination as Route);
    return (
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel">
          <Brand />
          <h1>Usage limit reached</h1>
          <p>{resolution.message || "This link has reached its usage limit."}</p>
          <Link href="/">Go to homepage</Link>
        </section>
      </main>
    );
  }
  if (resolution.kind === "used") {
    return (
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel">
          <Brand />
          <h1>Link already used</h1>
          <p>This single-use link has already been redeemed.</p>
          <Link href="/">Go to homepage</Link>
        </section>
      </main>
    );
  }

  const link = resolution.link;
  const destinationInspection = inspectUniversalDestination(
    link.destination_url,
    link.template_id,
  );
  const detected = detectAppLink(
    destinationInspection?.destinationType === "web"
      ? destinationInspection.destination
      : (link.external_fallback_url ??
          link.fallback_url ??
          destinationInspection?.nestedWebUrl ??
          ""),
  );
  const canonicalCandidate =
    link.destination_type === "web"
      ? (destinationInspection?.destination ?? link.destination_url)
      : (link.external_fallback_url ??
        link.fallback_url ??
        destinationInspection?.nestedWebUrl ??
        "");
  const safeCanonical = ownerSafeDestination(canonicalCandidate, link.fallback_url);
  const resolvedPublicTarget = await publicExternalLandingTarget(
    link.id,
    link.link_revision,
    link.destination_url,
    getSiteUrl().href,
  );
  const browserHref = resolvedPublicTarget ?? safeCanonical;
  const hasAppTarget =
    resolvedPublicTarget !== null &&
    destinationInspection?.hasAppRoute === true &&
    (Boolean(detected?.recognized) ||
      link.destination_type !== "web" ||
      Boolean(link.template_id));
  const validatedNative =
    hasAppTarget && destinationInspection?.destinationType !== "web"
      ? validatePublicUniversalDestination(link.destination_url, link.template_id)
      : null;
  const nativeHref =
    validatedNative && validatedNative.destinationType !== "web"
      ? validatedNative.destination
      : undefined;
  const nativePlatform =
    destinationInspection?.targetPlatform === "android" ||
    destinationInspection?.targetPlatform === "ios"
      ? destinationInspection.targetPlatform
      : null;
  const appId =
    hasAppTarget && !nativeHref
      ? (link.app_link_app ??
        detected?.appId ??
        getAppIdForTemplate(link.template_id ?? ""))
      : null;
  const appName = hasAppTarget
    ? nativeHref
      ? appNameForDestination(link.destination_url, link.template_id)
      : link.app_link_app
        ? getAppDisplayName(link.app_link_app)
        : detected?.recognized
          ? detected.appName
          : appNameForDestination(link.destination_url, link.template_id)
    : null;
  const contentType = hasAppTarget
    ? nativeHref
      ? contentTypeLabelForDestination(link.destination_url, link.template_id)
      : link.app_link_app && link.app_link_content_type
        ? getContentTypeLabel(link.app_link_app, link.app_link_content_type)
        : detected?.recognized
          ? detected.contentType
          : contentTypeLabelForDestination(link.destination_url, link.template_id)
    : null;
  const androidIntentHref = appId
    ? (buildAndroidIntentUrl(browserHref, appId) ?? browserHref)
    : browserHref;
  const iosRoute = buildIosRoute(browserHref, appId);
  const universalLinkHref = appId
    ? (iosRoute?.universalLink ?? browserHref)
    : browserHref;
  let opening: string | undefined;

  if (link.collection_enabled) {
    try {
      const requestHeaders = await headers();
      opening = newOpening(
        link.id,
        link.revision,
        link.link_revision,
        requestHeaders.get("referer"),
      );
    } catch {
      opening = undefined;
    }
  }

  let destinationHost = "the original website";
  try {
    destinationHost = new URL(browserHref).hostname;
  } catch {
    /* Safe fallback text. */
  }
  return (
    <main id="main" className="public-page opening-page">
      <section className="panel opening-panel">
        <Brand />
        {link.security_status === "suspicious" ? (
          <p className="warning-text" role="alert">
            This destination has been flagged for administrator review. Check the
            destination domain carefully before continuing.
          </p>
        ) : null}
        <h1>{appName ? `Open ${appName}` : "Open your link"}</h1>
        {link.collection_enabled ? (
          <p>
            Automatic opening does not share device or visit information. Choosing
            either manual Open button accepts the collection described in our{" "}
            <Link href="/privacy" target="_blank" rel="noreferrer">
              Privacy Policy
            </Link>
            .
          </p>
        ) : (
          <p>This link does not collect device or visit data.</p>
        )}
        <p>
          The three-second countdown automatically opens your destination. Cancel or
          close this page before the countdown ends to prevent opening.
        </p>
        {appName ? (
          <div className="external-destination-value">
            <span>Detected app</span>
            <strong>{appName}</strong>
            <span>Content type</span>
            <strong>{contentType ?? "App link"}</strong>
            <span>Canonical HTTPS link</span>
            <code>{browserHref}</code>
          </div>
        ) : (
          <div className="destination destination-prominent">
            <span>Canonical HTTPS destination</span>
            <strong>{destinationHost}</strong>
            <code>{browserHref}</code>
          </div>
        )}
        <OpeningNotice
          opening={opening}
          androidIntentHref={androidIntentHref}
          universalLinkHref={universalLinkHref}
          browserHref={browserHref}
          nativeHref={nativeHref}
          nativePlatform={nativePlatform}
          appName={appName}
          contentType={contentType}
          slug={link.source === "public_shortener" ? link.slug : null}
          qrOrigin={qrOrigin}
        />
      </section>
    </main>
  );
}
