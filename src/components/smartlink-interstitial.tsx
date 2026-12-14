import { notFound, redirect } from "next/navigation";
import { activeLink } from "@/lib/smartlinks";
import { newOpening } from "@/lib/opening";
import { ConsentChoice } from "@/components/consent-choice";
import { AbuseReportForm } from "@/components/abuse-report-form";
import { Brand } from "@/components/brand";

function SignalGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="signal-group">
      <dt>{title}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export async function SmartlinkInterstitial({
  slug,
  publicOnly = false,
}: {
  slug: string;
  publicOnly?: boolean;
}) {
  const link = await activeLink(slug, publicOnly ? "public_shortener" : undefined);
  if (!link) notFound();
  if (!link.collection_enabled) redirect(link.fallback_url);

  let opening: string;
  try {
    opening = newOpening(link.id, link.revision, link.link_revision);
  } catch {
    redirect(link.fallback_url);
  }

  const destination = new URL(link.destination_url);
  return (
    <main id="main" className="public-page">
      <section className="notice panel consent-panel">
        <Brand />
        <div className="consent-intro">
          <p className="eyebrow">Before you continue</p>
          <h1>Choose whether to share device information</h1>
          <p>
            Accept allows the link operator to collect limited browser and request
            information to understand repeat visits. Decline stores only minimal
            decision accounting. Public links continue to the destination above;
            administrator-created links use the configured fallback shown below when it
            differs.
          </p>
        </div>

        <div className="destination destination-prominent">
          <span>Destination host</span>
          <strong>{destination.hostname}</strong>
          <code>{link.destination_url}</code>
        </div>

        {link.source === "admin_created" &&
          link.fallback_url !== link.destination_url && (
            <div className="destination destination-prominent">
              <span>If you decline, you will continue to</span>
              <strong>{new URL(link.fallback_url).hostname}</strong>
              <code>{link.fallback_url}</code>
            </div>
          )}

        <section className="signal-disclosure" aria-labelledby="signal-heading">
          <div className="section-heading">
            <h2 id="signal-heading">What Accept may collect</h2>
            <span className="small muted">Only after your choice</span>
          </div>
          <dl className="signal-groups">
            <SignalGroup title="Browser and device">
              Full User-Agent, parsed browser, operating system and device details,
              Client Hints, platform and vendor, approximate processor and memory, and
              touch, pointer and hover capabilities.
            </SignalGroup>
            <SignalGroup title="Display and locale">
              Screen and viewport dimensions, orientation and display capabilities,
              preferred languages, resolved locale and time zone.
            </SignalGroup>
            <SignalGroup title="Browser capabilities">
              Coarse storage availability, connection type and network hints, WebGL
              availability and limited renderer information, and WebGPU availability
              where supported.
            </SignalGroup>
            <SignalGroup title="Request metadata">
              IP address and, when Vercel supplies them, country, region, time-zone and
              JA3/JA4 digest headers. Missing platform headers remain unavailable.
            </SignalGroup>
            <SignalGroup title="Privacy and analysis">
              Global Privacy Control and Do Not Track flags; Fingerprint v1 for
              production duplicate comparison; Fingerprint v2 in shadow-only mode; and a
              versioned trust assessment. These are not proof of identity or fraud.
            </SignalGroup>
          </dl>
          <p className="small muted">
            Accepted records are available to the link operator and expire after{" "}
            {link.retention_days} {link.retention_days === 1 ? "day" : "days"}.
            Accessibility preferences are not collected. Canvas or audio fingerprinting,
            font or plugin enumeration, battery, precise location, sensors, media-device
            enumeration, WebRTC IP probing and behavioral tracking are not used.
          </p>
          {link.notice_extra && (
            <div className="operator-notice">
              <strong>Additional operator notice</strong>
              <p>{link.notice_extra}</p>
            </div>
          )}
        </section>

        <ConsentChoice opening={opening} fallback={link.fallback_url} />
        <a className="small" href="/privacy" target="_blank" rel="noreferrer">
          Full privacy and signal information
        </a>
        {link.source === "public_shortener" && <AbuseReportForm slug={link.slug} />}
      </section>
    </main>
  );
}
