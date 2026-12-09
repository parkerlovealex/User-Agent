import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { getSiteUrl } from "@/lib/site-url";
import styles from "./privacy.module.css";

export const metadata: Metadata = {
  title: "Privacy Policy and Terms",
  description:
    "Read how User-Agent processes visitor information, retains data and provides its checker services.",
  alternates: { canonical: "/privacy" },
  openGraph: {
    type: "website",
    title: "Privacy Policy and Terms",
    description:
      "Read how User-Agent processes visitor information, retains data and provides its checker services.",
    url: "/privacy",
    images: ["/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Privacy Policy and Terms",
    description:
      "Read how User-Agent processes visitor information and provides its checker services.",
    images: ["/og-image.png"],
  },
};

type LegalItem = { heading: string; content: ReactNode };
type LegalSectionProps = { id: string; title: string; items: LegalItem[] };

const privacyItems: LegalItem[] = [
  {
    heading: "1.1 Operator and contact",
    content: (
      <>
        <p>
          The User-Agent checker is operated by Sudipto Kumar. Questions about this
          policy, visitor information or deletion requests can be sent to:
        </p>
        <address className={styles.contact}>
          Sudipto Kumar
          <br />
          <a href="mailto:karn.sudipto@gmail.com">karn.sudipto@gmail.com</a>
        </address>
      </>
    ),
  },
  {
    heading: "1.2 Current collection status",
    content: (
      <p>
        Application visitor collection starts only after a visitor selects Agree &amp;
        Continue. The server then creates or updates a visitor session and records the
        page view when storage is available. The operator can review stored records. If
        recording cannot be confirmed, the checker reports that explicitly and can
        display request-derived diagnostics without another database write or provider
        lookup. The application does not create a session, write visitor data or contact
        the IP enrichment provider before agreement.
      </p>
    ),
  },
  {
    heading: "1.3 Information collected after consent",
    content: (
      <>
        <p>
          After agreement, the application processes the following information to
          provide the checker and maintain a consented visit history:
        </p>
        <ul>
          <li>Public IP address and full browser User-Agent string.</li>
          <li>Parsed browser, operating system and device information.</li>
          <li>
            Browser Client Hints sent in request headers and, where supported,
            high-entropy browser Client Hints requested after agreement.
          </li>
          <li>
            Approximate IP location (country, region, city and available coordinates),
            ISP, ASN, organization and network information.
          </li>
          <li>Language, timezone and screen dimensions reported by the browser.</li>
          <li>
            Approved public page path, external referrer origin or approved internal
            referrer path, and visit timestamps. Query strings and fragments are
            discarded.
          </li>
          <li>In-app browser classification and field-level detection confidence.</li>
          <li>
            Post-consent bot and link-preview classifications. Pre-consent preview
            requests are not counted or stored by the application.
          </li>
          <li>
            A keyed hash of the client IP used for short-lived abuse-prevention rate
            limits. Per-IP rate-limit buckets expire two hours after their minute window
            ends and are removed by the daily cleanup task. Global provider budget
            counters are not visitor-specific.
          </li>
        </ul>
      </>
    ),
  },
  {
    heading: "1.4 IP intelligence provider",
    content: (
      <>
        <p>
          The IP enrichment provider is{" "}
          <a href="https://ipwho.is/" target="_blank" rel="noreferrer">
            ipwho.is
          </a>
          . After consent, if IP enrichment is enabled by the operator, the application
          may send a public IP address to this provider over HTTPS for available
          geolocation and network information.
        </p>
        <p>
          The free endpoint is selected for geolocation and available network fields
          such as ISP, ASN, organization and network domain. Proxy, VPN, Tor and hosting
          classifications are not included in the free plan. Missing values are not
          inferred. After confirmed collection, the server may query its DNS resolver
          for PTR records for the public IP. This query is separate from ipwho.is and
          may be observed by DNS infrastructure. PTR results and the additional
          displayed request headers are not written to the visitor database. A network
          domain is not treated as a reverse-DNS hostname.
        </p>
      </>
    ),
  },
  {
    heading: "1.5 Hosting and infrastructure processing",
    content: (
      <>
        <p>
          The website is intended to be hosted on Vercel Hobby. Vercel may independently
          process request information, including IP addresses, request headers and
          timestamps, to deliver, secure and operate its hosting platform. This
          infrastructure processing is separate from the application visitor database
          and may occur independently of the consent gate.
        </p>
        <p>
          The application&apos;s 90-day deletion process does not automatically control
          Vercel&apos;s independently maintained infrastructure records. Further
          information is available in the{" "}
          <a
            href="https://vercel.com/legal/privacy-policy"
            target="_blank"
            rel="noreferrer"
          >
            Vercel Privacy Policy
          </a>
          .
        </p>
      </>
    ),
  },
  {
    heading: "1.6 Cookies and consent preference",
    content: (
      <p>
        The application sets first-party ua_consent and ua_consent_sig cookies only
        after a visitor selects Agree &amp; Continue. Both are HttpOnly, SameSite=Lax
        and expire after 30 days; the signature is an HMAC bound to the visitor session
        token and verified by the server. The same consent action creates an HttpOnly
        ua_session cookie with a 30-day lifetime to group repeat visits. All three
        cookies are Secure on HTTPS deployments. The application does not use local
        storage or session storage for visitor tracking and does not install marketing
        cookies.
      </p>
    ),
  },
  {
    heading: "1.7 Retention and deletion",
    content: (
      <>
        <p>
          Application-controlled visitor sessions, page views, IP and network
          information, and consent records are retained for 90 days from the relevant
          session activity, page view or consent timestamp. An automated daily retention
          task deletes expired records after their retention period. The actual deletion
          run may occur at the next successful daily schedule. This schedule does not
          guarantee deletion of independently retained hosting logs, third-party
          provider records or backups.
        </p>
        <p>
          Visitors may ask about or request deletion of application-controlled records
          by contacting{" "}
          <a href="mailto:karn.sudipto@gmail.com">karn.sudipto@gmail.com</a>. The
          operator may request reasonable information to verify a request before acting.
        </p>
      </>
    ),
  },
  {
    heading: "1.8 Storage location and international processing",
    content: (
      <p>
        The application database is designed for Neon PostgreSQL in Singapore, AWS
        region ap-southeast-1. The operator must provision the database in that region
        before production collection is enabled. Hosting and external provider
        processing may involve infrastructure in other jurisdictions. Actual processing
        locations depend on the relevant service providers.
      </p>
    ),
  },
  {
    heading: "1.9 Security",
    content: (
      <p>
        The application uses HTTPS in production, restrictive security headers,
        same-origin checks for browser write endpoints, server-side payload validation,
        hashed session identifiers, database-backed rate limiting and parameterized
        database queries. No internet service can guarantee absolute security.
      </p>
    ),
  },
  {
    heading: "1.10 Owner administration",
    content: (
      <p>
        Stored visitor records are available only through the owner administration area,
        which uses a configured owner email and password, database-backed login rate
        limits, and a seven-day HttpOnly session cookie. The session token is stored
        only as a keyed hash and its server-side session record can be revoked at
        sign-out. Expired admin sessions are removed by the retention task. Login rate
        limiting uses keyed hashes of the request IP and submitted account identifier;
        the password is not stored. Sign-in, sign-out and record-deletion audit events
        are retained for up to 90 days. The admin area is excluded from application
        visitor tracking.
      </p>
    ),
  },
  {
    heading: "1.11 Diagnostic tools",
    content: (
      <p>
        After consent, an IP lookup may send the submitted public IP address to ipwho.is
        if enrichment is enabled, and to Cloudflare public DNS for reverse lookup. A DNS
        lookup sends the submitted domain name or reverse-IP query to Cloudflare over
        HTTPS. The IP intelligence cache may retain the queried address and result for
        up to 24 hours (15 minutes for attempted unavailable results), with expired
        entries removed by scheduled cleanup. DNS query values are not stored in
        application visitor records. Abuse prevention uses short-lived hashed client IP
        rate-limit keys. The subnet calculator processes its input in your browser;
        ordinary consented page views still apply. External providers have their own
        processing policies. Do not submit confidential hostnames.
      </p>
    ),
  },
  {
    heading: "1.12 Local privacy and WebRTC diagnostics",
    content: (
      <p>
        After consent, the optional privacy test reads browser-reported settings and
        gathers local WebRTC connection candidates only when you explicitly start it. It
        uses no remote peer, STUN or TURN server, camera or microphone. Browser
        networking may use local multicast DNS. Diagnostic results remain in page memory
        and are not sent to the application or stored in visitor records. Normal
        consented page-view collection still applies. The tool does not test DNS
        resolver leaks, public WebRTC egress or VPN bypass.
      </p>
    ),
  },
  {
    heading: "1.13 Policy changes",
    content: (
      <p>
        This draft may be updated as features, infrastructure and data-processing
        practices are implemented. Visitors should review this page for changes.
      </p>
    ),
  },
];

const termsItems: LegalItem[] = [
  {
    heading: "2.1 Acceptance",
    content: (
      <p>
        These draft terms describe the proposed conditions for using the User-Agent
        website and diagnostic tools. Visitors should review the consent notice and
        applicable service disclosures before use.
      </p>
    ),
  },
  {
    heading: "2.2 Service purpose",
    content: (
      <p>
        User-Agent is intended to provide IP address, browser, operating system, device,
        network and related diagnostic information.
      </p>
    ),
  },
  {
    heading: "2.3 Accuracy and availability",
    content: (
      <p>
        Browser identification, IP geolocation, network information and device detection
        may be incomplete or inaccurate. Results depend on browser signals, network
        configuration and third-party provider availability. Results are not guaranteed
        identity verification.
      </p>
    ),
  },
  {
    heading: "2.4 Acceptable use",
    content: (
      <p>
        Users must not use the service to violate applicable laws, interfere with the
        website, attempt unauthorized access, disrupt its operation or misuse
        information obtained through diagnostic tools.
      </p>
    ),
  },
  {
    heading: "2.5 External providers",
    content: (
      <p>
        Some information may depend on third-party services, including IP enrichment
        providers and hosting infrastructure. Their availability, accuracy and terms are
        outside the operator&apos;s direct control.
      </p>
    ),
  },
  {
    heading: "2.6 Availability and changes",
    content: (
      <p>
        The operator may update, restrict, suspend or discontinue features for
        maintenance, security or operational reasons.
      </p>
    ),
  },
  {
    heading: "2.7 No guaranteed results",
    content: (
      <p>
        The checker is an informational diagnostic service. It does not guarantee that a
        particular browser, device, person or network can be identified with complete
        certainty.
      </p>
    ),
  },
  {
    heading: "2.8 Contact",
    content: (
      <p>
        Questions about these draft terms can be sent to Sudipto Kumar at{" "}
        <a href="mailto:karn.sudipto@gmail.com">karn.sudipto@gmail.com</a>.
      </p>
    ),
  },
];

function LegalSection({ id, title, items }: LegalSectionProps) {
  const headingId = `${id}-heading`;
  return (
    <section className={styles.section} id={id} aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {items.map((item) => (
        <div key={item.heading}>
          <h3>{item.heading}</h3>
          {item.content}
        </div>
      ))}
    </section>
  );
}

export default async function PrivacyPage() {
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  const pageSchema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Privacy Policy and Terms",
    url: new URL("/privacy", getSiteUrl()).toString(),
    description: "Privacy and terms information for the User-Agent checker.",
  };

  return (
    <>
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(pageSchema).replace(/</g, "\\u003c"),
        }}
      />
      <article className={styles.page}>
        <header className={styles["page-header"]}>
          <h1 className={styles.title}>Privacy and Terms</h1>
          <p className={styles.introduction}>
            Information about the User-Agent checker, visitor data processing and the
            conditions for using the service.
          </p>
        </header>
        <aside className={styles["draft-notice"]}>
          <p>
            <strong>Draft for legal review.</strong> This document is a working draft
            based on the project facts. It has not been reviewed by a qualified legal
            professional and does not claim legal compliance in any jurisdiction.
          </p>
        </aside>
        <LegalSection
          id="privacy-policy"
          title="1. Privacy Policy"
          items={privacyItems}
        />
        <LegalSection id="terms" title="2. Terms of Use" items={termsItems} />
        <nav
          className={styles["document-navigation"]}
          aria-label="Legal document navigation"
        >
          <Link href="/">Return to checker</Link>
          <Link href="/privacy#terms">Terms of Use</Link>
        </nav>
      </article>
    </>
  );
}
