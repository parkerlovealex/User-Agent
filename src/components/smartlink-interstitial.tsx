import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { headers, cookies } from "next/headers";
import { resolveActiveLink, type OpeningResolution } from "@/lib/smartlinks";
import { newOpening } from "@/lib/opening";
import { OpeningNotice } from "@/components/opening-notice";
import { PasswordGate } from "@/components/password-gate";
import { verifyPasswordGateToken, LINK_PASSWORD_COOKIE } from "@/lib/link-password";
import { Brand } from "@/components/brand";
import Link from "next/link";
import { getDatabase } from "@/lib/database";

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
    initialResolution ?? (await resolveActiveLink(slug, source, false));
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
    const checkedAtMs = typeof checkedAt === "string" ? Date.parse(checkedAt) : Number.NaN;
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
            <p className="small muted">The underlying short URL has not been disabled.</p>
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
      resolution = await resolveActiveLink(slug, source, true);
  }

  if (resolution.kind === "unavailable") notFound();
  if (resolution.kind === "password_required") {
    return (
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel">
          <Brand />
          <h1>Password required</h1>
          <PasswordGate slug={slug} />
          <p className="small muted"><Link href="/privacy">Privacy Policy</Link></p>
        </section>
      </main>
    );
  }
  if (resolution.kind === "expired") {
    if (resolution.destination) redirect(resolution.destination as Route);
    return (
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel"><Brand /><h1>Link expired</h1>
          <p>{resolution.message || "This link has expired."}</p>
          <Link href="/">Go to homepage</Link>
        </section>
      </main>
    );
  }
  if (resolution.kind === "scheduled") {
    return (
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel"><Brand /><h1>Link not active yet</h1>
          <p>This link is scheduled to become available at {resolution.startsAt.toLocaleString(undefined, { timeZone: resolution.timezone })}.</p>
          <Link href="/">Go to homepage</Link>
        </section>
      </main>
    );
  }
  if (resolution.kind === "limited") {
    if (resolution.destination) redirect(resolution.destination as Route);
    return (
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel"><Brand /><h1>Usage limit reached</h1>
          <p>{resolution.message || "This link has reached its usage limit."}</p>
          <Link href="/">Go to homepage</Link>
        </section>
      </main>
    );
  }
  if (resolution.kind === "used") {
    return (
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel"><Brand /><h1>Link already used</h1>
          <p>This single-use link has already been redeemed.</p>
          <Link href="/">Go to homepage</Link>
        </section>
      </main>
    );
  }

  const link = resolution.link;
  if (!link.collection_enabled) redirect(link.fallback_url as Route);

  let opening: string;
  try {
    const requestHeaders = await headers();
    opening = newOpening(
      link.id,
      link.revision,
      link.link_revision,
      requestHeaders.get("referer"),
    );
  } catch {
    redirect(link.destination_url as Route);
  }

  const continuation = `/api/continue?opening=${encodeURIComponent(opening)}`;
  const noScriptContinuation = `${continuation}&noscript=1`;
  return (
    <>
      <head>
        <noscript>
          <meta httpEquiv="refresh" content={`3;url=${noScriptContinuation}`} />
        </noscript>
      </head>
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel">
          <Brand />
          {link.security_status === "suspicious" ? (
            <p className="warning-text" role="alert">
              This destination has been flagged for administrator review. Check the destination domain carefully before continuing.
            </p>
          ) : null}
          <h1>Opening your link</h1>
          <p>
            We collect device and visit data when this link opens, as described in our{" "}
            <Link href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</Link>.
          </p>
          <p>Cancel or close this page before the countdown ends to avoid sharing.</p>
          {link.notice_extra ? <p>{link.notice_extra}</p> : null}
          <div className="destination destination-prominent">
            <span>Destination</span>
            <strong>{new URL(link.destination_url).hostname}</strong>
          </div>
          <OpeningNotice
            opening={opening}
            continuation={continuation}
            slug={link.source === "public_shortener" ? link.slug : null}
            qrOrigin={qrOrigin}
          />
        </section>
      </main>
    </>
  );
}
