import { Brand } from "@/components/brand";

export const metadata = {
  title: "Privacy, consent and signal catalog",
  description:
    "How Smartlink handles request details, consented device signals and short links.",
  robots: { index: true, follow: true },
};

export default function Privacy() {
  return (
    <main id="main" className="public-page">
      <article className="panel notice privacy-page">
        <Brand />
        <p className="eyebrow">Privacy information</p>
        <h1>Privacy, consent and signal catalog</h1>

        <section>
          <h2>Homepage request checker</h2>
          <p>
            The public homepage displays the User-Agent header supplied with the current
            request and the client IP address only when a trusted Vercel request header
            is available. These values are rendered for the visitor and are not written
            to Smartlink analytics, device records, logs created by this application or
            fingerprint calculations. The homepage does not run browser capability
            probes, device collection or fingerprinting. Visitor-specific pages and
            responses use private no-store caching.
          </p>
        </section>

        <section>
          <h2>Public short URLs</h2>
          <p>
            A visitor can create a short URL without an account. The application stores
            the destination, public slug, an internal administrative link name, source
            classification, status and creation details. Internal names are not shown
            publicly. Public creation and availability checks are rate-limited using
            keyed hashes of trusted client IP metadata where available. The application
            does not fetch submitted destinations.
          </p>
          <p>
            The destination host and URL are shown on the interstitial before the
            visitor chooses whether to continue. Social preview metadata contains
            Smartlink branding only and does not import the destination page&apos;s
            title, image, favicon or description. Short URLs are resolvable by design;
            no promise is made that scanners or platforms cannot resolve them.
          </p>
          <p>
            A public link report may contain a selected reason and optional details. The
            application stores no raw reporter IP or User-Agent with the report. A keyed
            IP hash may be stored for abuse controls. Reports expire according to the
            configured retention period.
          </p>
        </section>

        <section>
          <h2>Your choice on a Smartlink</h2>
          <p>
            Each Smartlink asks for affirmative permission before the application reads
            or stores device-intelligence observations. If you decline, the application
            records only minimal link, time and decision accounting. It does not store
            device attributes, fingerprint material, IP address, User-Agent, enrichment
            or a trust score for a declined visit. A declined public short URL continues
            to its destination; a declined administrator-created Smartlink uses the
            fallback configured by its operator. Hosting infrastructure still processes
            connection information needed to deliver requests.
          </p>
        </section>

        <section>
          <h2>Signals that may be collected after Accept</h2>
          <dl className="privacy-signal-list">
            <div>
              <dt>Request and browser identity</dt>
              <dd>
                IP address, full User-Agent, parsed browser and browser version, browser
                engine, application or in-app browser, operating system and version,
                device category, manufacturer, brand, family and model.
              </dd>
            </div>
            <div>
              <dt>Client Hints and runtime</dt>
              <dd>
                Low- and high-entropy Client Hints where the browser supplies them;
                navigator platform and vendor; approximate hardware concurrency and
                device memory; touch points; cookie support; and online state.
              </dd>
            </div>
            <div>
              <dt>Display and locale</dt>
              <dd>
                Screen and available-screen dimensions, viewport dimensions, pixel
                ratio, orientation, color depth, display gamut and dynamic-range
                capability where supported; language preferences, resolved locale and
                time zone.
              </dd>
            </div>
            <div>
              <dt>Input and storage capabilities</dt>
              <dd>
                Pointer, hover, coarse/fine pointer and touch capability; cookie,
                local-storage, IndexedDB and Storage API availability; and a coarse
                storage estimate where supported. Accessibility-preference signals are
                not collected.
              </dd>
            </div>
            <div>
              <dt>Graphics and network capabilities</dt>
              <dd>
                WebGL availability/version, limited capability limits and a
                privacy-reduced renderer value where exposed; WebGPU and adapter
                availability; coarse Network Information API connection type, downlink
                and RTT; and Save-Data.
              </dd>
            </div>
            <div>
              <dt>Privacy preference flags</dt>
              <dd>
                Global Privacy Control and Do Not Track flags after consent. They do not
                replace affirmative consent and do not change the trust score.
              </dd>
            </div>
            <div>
              <dt>Vercel request metadata</dt>
              <dd>
                JA3/JA4 digest and coarse country, region and time-zone values only when
                the platform supplies the corresponding trusted headers. Missing headers
                remain unavailable. No latitude, longitude, postal code, city-level
                enrichment, ASN/ISP classification or paid IP-intelligence lookup is
                performed.
              </dd>
            </div>
            <div>
              <dt>Fingerprint and trust</dt>
              <dd>
                Fingerprint v1 remains the production duplicate decision. Fingerprint v2
                is a shadow-only comparison. Versioned trust scores are probabilistic
                evidence and never prove identity or fraud.
              </dd>
            </div>
          </dl>
        </section>

        <section>
          <h2>Fingerprinting and trust assessment</h2>
          <p>
            Fingerprint v1 remains the production duplicate-comparison method.
            Fingerprint v2 uses a documented allowlist of normalized, comparatively
            stable signals and a server-side keyed hash, but runs in shadow comparison
            mode only. It does not change production duplicate decisions. Neither
            version proves that visits came from the same physical device.
          </p>
          <p>
            The server calculates a versioned 0–100 trust score from available
            consistency and traffic evidence. Missing browser APIs are neutral. Privacy
            preferences, privacy-focused browsers and unavailable signals are not
            treated as proof of abuse. The score does not deny consent, block navigation
            or change a destination.
          </p>
        </section>

        <section>
          <h2>Methods not used</h2>
          <p>
            The application does not perform canvas image or audio fingerprinting, font
            or plugin enumeration, battery collection, motion or orientation sensor
            collection, precise geolocation, media-device enumeration, WebRTC IP
            probing, contacts or clipboard access, installed-app detection, permission
            probing, keystroke or behavioral tracking, hidden tracking pixels or
            cross-site tracking. A canvas element may host a WebGL context after
            consent; the application does not draw an image, read canvas pixels or hash
            a canvas image.
          </p>
          <p>
            BotID is not installed. Its client-side injection lifecycle is not used
            because this release does not rely on an unverified guarantee that it loads
            only after Accept.
          </p>
        </section>

        <section>
          <h2>Access, retention and deletion</h2>
          <p>
            Administrators can review, export and delete accepted records. Records
            expire according to the configured retention period, which defaults to 90
            days. Expired visit and report data is removed by scheduled cleanup. Contact
            the link operator to request deletion. Hosting infrastructure may process
            connection metadata to deliver requests; this is separate from the
            application&apos;s consented intelligence records.
          </p>
        </section>
      </article>
    </main>
  );
}
