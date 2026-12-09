import { headers } from "next/headers";
import { ConsentExperience } from "@/components/consent-experience";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

function serializeJsonLd(value: Record<string, string>): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export default async function HomePage() {
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  const applicationSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "User-Agent",
    url: getSiteUrl().toString(),
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    description: "An IP address and browser information checker.",
  };

  return (
    <>
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(applicationSchema) }}
      />
      <ConsentExperience />
    </>
  );
}
