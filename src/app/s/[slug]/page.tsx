import { notFound, redirect } from "next/navigation";
import { activeLink } from "@/lib/smartlinks";
import { newOpening } from "@/lib/opening";
import { collectionNotice } from "@/lib/notice";
import { ConsentChoice } from "@/components/consent-choice";
import { Brand } from "@/components/brand";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Continue to your destination",
  referrer: "same-origin" as const,
};
export default async function Smartlink({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const link = await activeLink((await params).slug);
  if (!link) notFound();
  if (!link.collection_enabled) redirect(link.fallback_url);
  let opening: string;
  try {
    opening = newOpening(link.id, link.revision, link.link_revision);
  } catch {
    redirect(link.fallback_url);
  }
  return (
    <main id="main" className="public-page">
      <section className="notice panel">
        <Brand />
        <h1>Share device information?</h1>
        <p className="notice-text">
          {collectionNotice(link.retention_days, link.notice_extra)}
        </p>
        <div className="destination">
          <span>Destination</span>
          <strong>{new URL(link.destination_url).hostname}</strong>
        </div>
        <ConsentChoice opening={opening} fallback={link.fallback_url} />
        <a className="small" href="/privacy" target="_blank" rel="noreferrer">
          Device data and privacy
        </a>
      </section>
    </main>
  );
}
