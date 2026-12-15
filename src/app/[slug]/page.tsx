import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SmartlinkInterstitial } from "@/components/smartlink-interstitial";
import { isReservedRoute } from "@/lib/shortener-shared";

export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const url = `/${slug}`;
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

export default async function PublicShortlink({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (isReservedRoute(slug)) notFound();
  return <SmartlinkInterstitial slug={slug} publicOnly />;
}
