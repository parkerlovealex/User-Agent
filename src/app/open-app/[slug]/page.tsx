import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { CopyValue } from "@/components/actions";
import { ExternalAppLauncher } from "@/components/external-app-launcher";
import { resolveActiveLink } from "@/lib/smartlinks";
import { getSiteUrl } from "@/lib/site-url";
import { consumeExternalOpenToken } from "@/lib/external-open";
import {
  appNameForDestination,
  inspectUniversalDestination,
  resolveExternalFallback,
} from "@/lib/universal-links";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function OpenAppLanding({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ open?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const resolution = await resolveActiveLink(slug, "public_shortener", false, false, true);
  if (resolution.kind === "unavailable") notFound();
  if (resolution.kind !== "ready") redirect(`/${slug}`);

  const link = resolution.link;
  const destinationInspection = inspectUniversalDestination(
    link.destination_url,
    link.template_id,
  );
  if (destinationInspection?.autoLaunchAfterNotice !== true) redirect(`/${slug}`);
  if (!(await consumeExternalOpenToken(query.open, link.id, link.link_revision)))
    redirect(`/${slug}`);

  const appName = appNameForDestination(link.destination_url, link.template_id);
  const fallbackUrl = resolveExternalFallback(
    link.destination_url,
    link.destination_type,
    link.external_fallback_url,
    link.fallback_url,
    getSiteUrl().href,
  );
  return (
    <>
      <head>
        <noscript>
          <meta httpEquiv="refresh" content={`0;url=${link.destination_url}`} />
        </noscript>
      </head>
      <main id="main" className="public-page opening-page">
      <section className="panel opening-panel external-open-panel">
        <Brand />
        <p className="eyebrow">EXTERNAL DESTINATION</p>
        <h1>Opening {appName}</h1>
        <p>
          The three-second notice has finished. Your browser is attempting to open the app.
          If it does not open, retry or use the website fallback.
        </p>
        <div className="external-destination-value">
          <span>App to open</span>
          <strong>{appName}</strong>
          <span>Destination</span>
          <code>{link.destination_url}</code>
          <CopyValue value={link.destination_url} label="Copy original link" />
        </div>
        <ExternalAppLauncher
          appName={appName}
          destination={link.destination_url}
          fallbackUrl={fallbackUrl}
        />
        <p className="small muted">
          App availability is not detected by this website. Opening an email, phone or message
          handler only prepares its native screen; it does not send a message or place a call.
        </p>
        <p className="small muted">
          <Link href="/privacy">Privacy Policy</Link> · <Link href="/">Home</Link>
        </p>
      </section>
      </main>
    </>
  );
}
