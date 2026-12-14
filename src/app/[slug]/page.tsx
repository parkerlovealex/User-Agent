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
      "Review the destination and choose whether to share device information.",
    referrer: "same-origin",
    openGraph: {
      title: "Smartlink — Destination preview",
      description: "Review the destination before continuing.",
      siteName: "Smartlink",
      type: "website",
      url,
      images: ["/opengraph-image"],
    },
    twitter: {
      card: "summary_large_image",
      title: "Smartlink — Destination preview",
      description: "Review the destination before continuing.",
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
