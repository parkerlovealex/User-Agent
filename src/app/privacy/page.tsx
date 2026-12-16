import Link from "next/link";
import { Brand } from "@/components/brand";
import { getSettings } from "@/lib/smartlinks";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Privacy Policy",
  description:
    "What Smartlink records when a short link opens, how long records are kept and how to contact the operator.",
  robots: { index: true, follow: true },
};

export default async function Privacy() {
  let additionalNotice = "";
  try {
    const settings = await getSettings();
    additionalNotice = settings.notice_extra;
  } catch {
    additionalNotice = "";
  }
  return (
    <main id="main" className="public-page">
      <article className="panel notice privacy-page">
        <Brand />
        <p className="eyebrow">Privacy information</p>
        <h1>Privacy Policy</h1>

        <section>
          <h2>What happens when a short link opens</h2>
          <p>
            A short link shows a small notice and a three-second countdown. During that
            time, supported browser observations are read locally in the open tab. They
            are not sent to our server during the countdown. When the countdown finishes
            and the link opens, the browser sends those observations to us for the
            Smartlink visit record.
          </p>
          <p>
            Press <strong>Cancel / Go back</strong> or close the tab before the countdown
            ends to avoid sending the locally held observations. Cancel stores only a
            minimal link, time and cancellation count. Closing the tab before the countdown ends sends no collection or cancellation
            request and creates no visit record. If JavaScript is disabled, or the client collection cannot finish before its deadline, a three-second fallback opens the link and records only server-observable request details;
            browser-only observations and fingerprints are unavailable in that case.
          </p>
          {additionalNotice && (
            <p className="notice-text">
              <strong>Additional operator notice:</strong> {additionalNotice}
            </p>
          )}
        </section>

        <section>
          <h2>Information recorded when JavaScript is enabled</h2>
          <dl className="privacy-signal-list">
            <div>
              <dt>Browser and device observations</dt>
              <dd>
                Full User-Agent; parsed browser, browser version, engine, operating
                system, device category and model; supported Client Hints; navigator
                platform and vendor; approximate processor and memory values; touch,
                pointer and hover capabilities; screen and viewport dimensions; display
                capabilities; language, locale and time zone; coarse storage and network
                capabilities; minimized WebGL capabilities and renderer; WebGPU
                availability; and Global Privacy Control and Do Not Track flags.
              </dd>
            </div>
            <div>
              <dt>Server request information</dt>
              <dd>
                Trusted client IP when supplied by Vercel, full request User-Agent,
                original referrer, Accept-Language, Client Hints request headers, and
                Vercel country, region, time-zone and JA3/JA4 digest values only when
                those trusted platform headers are present. Missing values remain
                unavailable. JA3/JA4 describe TLS connection characteristics, not a
                physical device.
              </dd>
            </div>
            <div>
              <dt>Fingerprint and trust</dt>
              <dd>
                Fingerprint v1 remains the production duplicate-comparison method.
                Fingerprint v2 is a shadow-only comparison. The versioned trust score is
                probabilistic evidence; it does not prove identity or fraud, block
                navigation or change the destination.
              </dd>
            </div>
          </dl>
        </section>

        <section>
          <h2>First-party visitor cookie</h2>
          <p>
            The notice response sets a random first-party cookie named for Smartlink.
            It is HttpOnly, Secure on HTTPS, SameSite=Lax and has a 90-day lifetime. Its
            raw value is not stored in the database; the application stores a keyed
            HMAC of the value to group repeat visits from the same browser. The proxy
            sets it for syntactically valid short-link paths; an unknown slug may also
            receive the cookie but creates no visit record. Cancelled
            visits do not store this cookie value or its hash. A JavaScript-disabled or timed-out opening may store the hash with its server-only request record.
          </p>
        </section>

        <section>
          <h2>Server-only records</h2>
          <p>
            When JavaScript is unavailable or client collection times out, the fallback records the
            trusted IP if available, User-Agent, parsed User-Agent and Client Hints
            information, referrer, Accept-Language, available Vercel metadata and the
            HMACed visitor cookie. Screen dimensions, WebGL/WebGPU observations,
            navigator-only values and browser fingerprints are not available and are
            not invented. These records are marked as server-only in the admin console.
          </p>
        </section>

        <section>
          <h2>Information we do not collect</h2>
          <p>
            We do not use accessibility-preference signals, canvas image or audio
            fingerprinting, font or plugin enumeration, battery status, precise
            geolocation, motion or orientation sensors, media-device enumeration,
            WebRTC IP probing, contacts, clipboard contents, installed-app detection,
            permission probing, keystroke or behavioral tracking, hidden pixels or
            cross-site tracking. We do not use BotID or paid IP-intelligence services.
          </p>
        </section>

        <section>
          <h2>Short links and abuse reports</h2>
          <p>
            Creating a public short link stores its destination, slug, internal
            administrative name, source, status and creation details. Shortening a URL
            does not itself fetch the destination. If you explicitly use a remote Link
            Tool, the server makes a bounded HTTP(S) request to the submitted public
            host using SSRF protections; Open Graph inspection also checks robots.txt.
            No third-party reputation service is configured. Destination information
            is shown before the short link opens. Abuse reports can be submitted using the report control associated
            with a public link; reports are reviewed by an administrator and retained
            according to the configured period.
          </p>
        </section>

        <section>
          <h2>Retention, access and contact</h2>
          <p>
            Visit and report records are retained for the configured period, which
            defaults to 90 days, and are removed by scheduled retention cleanup.
            Administrators can review, export and delete retained visit records. We do
            not sell personal data. For privacy or deletion requests, contact{" "}
            <a href="mailto:karn.sudipto@gmail.com">karn.sudipto@gmail.com</a>.
          </p>
        </section>

        <p className="small muted">
          Return to the <Link href="/">Smartlink homepage</Link>.
        </p>
      </article>
      <p className="small"><Link href="/privacy/delete">Request data deletion</Link></p>
    </main>
  );
}
