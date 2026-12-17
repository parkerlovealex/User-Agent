import type { Metadata } from "next";
import { SmartlinkInterstitial } from "@/components/smartlink-interstitial";
import { notFound } from "next/navigation";
import { activeLinkExists, resolveActiveLink } from "@/lib/smartlinks";

export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!(await activeLinkExists(slug))) notFound();
  const url = `/s/${slug}`;
  return {
    title: "Continue to your destination",
    description:
      "A short opening notice appears before your destination opens.",
    referrer: "same-origin",
    openGraph: {
      title: "Smartlink — Open your link",
      description: "Review the destination and Privacy Policy before the link opens.",
      siteName: "Smartlink",
      type: "website",
      url,
      images: ["/opengraph-image"],
    },
    twitter: {
      card: "summary_large_image",
      title: "Smartlink — Open your link",
      description: "Review the destination and Privacy Policy before the link opens.",
      images: ["/opengraph-image"],
    },
  };
}

export default async function LegacySmartlink({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ qr?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const resolution = await resolveActiveLink(slug, undefined, false, false);
  if (resolution.kind === "unavailable") notFound();
  return (
    <SmartlinkInterstitial
      slug={slug}
      qrOrigin={query.qr === "1"}
      initialResolution={resolution}
    />
  );
}
