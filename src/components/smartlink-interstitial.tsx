import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { activeLink } from "@/lib/smartlinks";
import { newOpening } from "@/lib/opening";
import { OpeningNotice } from "@/components/opening-notice";
import { Brand } from "@/components/brand";
import Link from "next/link";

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
    const requestHeaders = await headers();
    opening = newOpening(
      link.id,
      link.revision,
      link.link_revision,
      requestHeaders.get("referer"),
    );
  } catch {
    redirect(link.fallback_url);
  }

  const continuation = `/api/continue?opening=${encodeURIComponent(opening)}`;
  const noScriptContinuation = `${continuation}&noscript=1`;
  return (
    <>
      <head>
        <noscript>
          <meta
            httpEquiv="refresh"
            content={`3;url=${noScriptContinuation}`}
          />
        </noscript>
      </head>
      <main id="main" className="public-page opening-page">
        <section className="panel opening-panel">
          <Brand />
          <h1>Opening your link</h1>
          <p>
            We collect device and visit data when this link opens, as described in our{" "}
            <Link href="/privacy" target="_blank" rel="noreferrer">
              Privacy Policy
            </Link>
            .
          </p>
          <p>Cancel or close this page before the countdown ends to avoid sharing.</p>
          {link.notice_extra ? (
            <p>{link.notice_extra}</p>
          ) : null}
          <div className="destination destination-prominent">
            <span>Destination</span>
            <strong>{new URL(link.destination_url).hostname}</strong>
          </div>
          <OpeningNotice
            opening={opening}
            continuation={continuation}
            slug={link.source === "public_shortener" ? link.slug : null}
          />
        </section>
      </main>
    </>
  );
}
