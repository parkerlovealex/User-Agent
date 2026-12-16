import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { CopyValue } from "@/components/actions";
import { PublicShortenerForm } from "@/components/public-shortener-form";
import { getClientIp } from "@/lib/request-security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "User-Agent and IP checker with a free URL shortener",
  description:
    "View the User-Agent and public IP supplied with your request, or create a short URL without an account.",
  robots: { index: true, follow: true },
  openGraph: {
    title: "Smartlink — User-Agent checker and URL shortener",
    description: "Check request details and create a short URL without an account.",
    siteName: "Smartlink",
    type: "website",
    url: "/",
    images: ["/opengraph-image"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Smartlink — User-Agent checker and URL shortener",
    description: "Check request details and create a short URL without an account.",
    images: ["/opengraph-image"],
  },
};

export default async function Home() {
  const requestHeaders = new Headers(await headers());
  const userAgent = requestHeaders.get("user-agent");
  const ipAddress = getClientIp(requestHeaders);

  return (
    <main id="main" className="home-page">
      <header className="public-header">
        <Link href="/" aria-label="Smartlink home">
          <Brand />
        </Link>
        <div className="actions">
          <Link className="text-button" href="/tools">Link Tools</Link>
          <Link className="text-button" href="/privacy">Privacy</Link>
        </div>
      </header>

      <section className="home-intro">
        <p className="eyebrow">Request information</p>
        <h1>Check your User-Agent and IP address</h1>
        <p className="home-lede">
          See the request details supplied by your browser and create short URLs without
          signing in.
        </p>
      </section>

      <section className="request-info-grid" aria-label="Your request information">
        <article className="panel request-info-card">
          <div className="section-heading">
            <h2>Your User-Agent</h2>
            <span className="small muted">Request header</span>
          </div>
          {userAgent ? (
            <>
              <code className="request-value">{userAgent}</code>
              <CopyValue value={userAgent} label="Copy User-Agent" />
            </>
          ) : (
            <p className="muted">
              No User-Agent header was supplied with this request.
            </p>
          )}
        </article>

        <article className="panel request-info-card">
          <div className="section-heading">
            <h2>Your public IP address</h2>
            <span className="small muted">Trusted platform metadata</span>
          </div>
          {ipAddress ? (
            <>
              <code className="request-value">{ipAddress}</code>
              <CopyValue value={ipAddress} label="Copy IP address" />
            </>
          ) : (
            <p className="muted">
              Not available. This deployment has not supplied a trusted client IP
              header.
            </p>
          )}
        </article>
      </section>

      <section className="panel shortener-panel" aria-labelledby="shortener-heading">
        <div className="shortener-heading">
          <p className="eyebrow">Create a link</p>
          <h2 id="shortener-heading">URL Shortener</h2>
          <p className="muted">
            Shorten a public HTTP or HTTPS URL. No account, email address or password is
            required.
          </p>
        </div>
        <div className="form-stack">
          <PublicShortenerForm />
          <p className="small muted">By creating a link, you agree to our <Link href="/privacy">Privacy Policy</Link>.</p>
        </div>
      </section>

      <footer className="public-footer">
        <span>Smartlink</span>
        <Link href="/privacy">Privacy Policy</Link>
      </footer>
    </main>
  );
}
