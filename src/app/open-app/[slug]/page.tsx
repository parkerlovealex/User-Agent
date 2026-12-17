import { notFound, redirect } from "next/navigation";
import { isValidAutomaticSlug, isValidCustomAlias } from "@/lib/shortener-shared";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function LegacyOpenAppLanding({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!isValidAutomaticSlug(slug) && !isValidCustomAlias(slug)) notFound();
  // 3.0.0 retires the old post-countdown auto-launch landing. Existing links
  // return to the three-choice interstitial, which now attempts automatic navigation after three seconds.
  redirect(`/${slug}`);
}
