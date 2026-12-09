import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();

  return [
    { url: siteUrl.toString(), changeFrequency: "weekly", priority: 1 },
    ...[
      "/tools/ip-lookup",
      "/tools/dns-lookup",
      "/tools/subnet-calculator",
      "/tools/privacy-webrtc",
    ].map((path) => ({
      url: new URL(path, siteUrl).toString(),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    {
      url: new URL("/privacy", siteUrl).toString(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];
}
