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
            A short link shows a three-second notice with three explicit choices:
            <strong>Open in app</strong>, <strong>Open in browser</strong>, and{" "}
            <strong>Cancel</strong>. The countdown automatically opens the destination
            without consenting to optional collection. The app option remains a real
            visitor-activated link. The notice displays the app name, content type and
            canonical HTTPS destination, not internal app routes or package identifiers.
          </p>
          <p>
            No browser observations are read and no consent or collection request is
            sent while the countdown runs. Choosing Cancel stops the countdown and
            returns to the home page without launching the destination. When collection
            is enabled, browser observations are read and sent only after the visitor
            chooses Open in app or Open in browser under the displayed consent terms.
            Automatic navigation creates no visit record or visitor cookie. Closing
            before the countdown ends also stops navigation and collection. If
            JavaScript is disabled, the static HTTPS browser option and Cancel link
            remain available; the page does not auto-navigate and the no-script choice
            does not create a visit record.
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
                availability; PDF viewer flag; browser plugin names; a coarse processor
                speed bucket; WebRTC network candidates, which can include local and
                public IP addresses; DNS resolver servers detected through a DNS leak
                check service (bash.ws); and Global Privacy Control and Do Not Track
                flags.
              </dd>
            </div>
            <div>
              <dt>Server request information</dt>
              <dd>
                Trusted client IP when supplied by Vercel, full request User-Agent,
                original referrer, Accept-Language, X-Requested-With, Accept,
                Accept-Encoding, Sec-Fetch and Upgrade-Insecure-Requests headers, Client
                Hints request headers, and Vercel country, region, time-zone and JA3/JA4
                digest values only when those trusted platform headers are present.
                Missing values remain unavailable. JA3/JA4 describe TLS connection
                characteristics, not a physical device.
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
            A random first-party cookie named for Smartlink is issued only after the
            visitor explicitly chooses Open in app or Open in browser and the
            accepted-consent response is returned. It is HttpOnly, Secure on HTTPS,
            SameSite=Lax and has a 90-day lifetime. Its raw value is not stored in the
            database; the application stores a keyed HMAC of the value to group repeat
            visits from the same browser. The notice response does not set a cookie. A
            Cancel choice or tab close before an explicit open choice therefore creates
            no cookie or cookie hash. A server-only record can include a cookie hash
            only when the visitor already has a cookie from a previous accepted visit.
          </p>
        </section>

        <section>
          <h2>Server-only records</h2>
          <p>
            Automatic opening, JavaScript-disabled navigation and collection failure do
            not create server-only visit records. Historical server-only records may
            remain until their configured retention period ends.
          </p>
        </section>

        <section>
          <h2>Information we do not collect</h2>
          <p>
            We do not use accessibility-preference signals, canvas image or audio
            fingerprinting, font or plugin enumeration, battery status, precise
            geolocation, motion or orientation sensors, media-device enumeration, WebRTC
            IP probing, contacts, clipboard contents, installed-app detection,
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
            host using SSRF protections; short-link expansion uses HTTPS-only validated
            redirects, pinned public DNS results and a strict hop limit. No third-party
            reputation service is configured. Destination information is shown before
            the short link opens. For detected app links, the app name, content type and
            canonical HTTPS destination are shown. The destination opens automatically
            after three seconds; visitors can also choose an open option or cancel.
            Abuse reports can be submitted using the report control associated with a
            public link; reports are reviewed by an administrator and retained according
            to the configured period.
          </p>
        </section>

        <section>
          <h2>Device-catalog research data attribution</h2>
          <p>
            The administrator-operated device research catalog may use public reference
            data from TechAPI to propose missing device specifications. TechAPI data is
            licensed under
            <strong>
              {" "}
              Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)
            </strong>
            . Attribution:{" "}
            <a
              href="https://github.com/GetTechAPI/TechAPI"
              target="_blank"
              rel="noopener noreferrer"
            >
              Data from TechAPI
            </a>
            , under the{" "}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noopener noreferrer"
            >
              CC BY-SA 4.0 licence
            </a>
            . The application stores source links and candidate-grade evidence for
            administrator review. TechAPI data is not automatically treated as verified
            device identity. Any redistributed adaptation of TechAPI data must retain
            attribution and comply with the same share-alike licence.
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
      <p className="small">
        <Link href="/privacy/delete">Request data deletion</Link>
      </p>
      <p>
        Where conversion measurement is enabled, Smartlink stores goal, link and click
        attribution, conversion value, currency, timestamp and an idempotency key for up
        to 90 days. Server-to-server postbacks are authenticated with per-goal
        signatures. Redirect rules use device type, operating system, country and
        language to select a destination; the final destination domain is shown on the
        opening notice.
      </p>
    </main>
  );
}
