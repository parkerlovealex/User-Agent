import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { getSiteUrl } from "@/lib/site-url";
import { ConsentExperience } from "./consent-experience";
import styles from "./tools.module.css";

export type ToolPath =
  | "/tools/ip-lookup"
  | "/tools/dns-lookup"
  | "/tools/subnet-calculator"
  | "/tools/privacy-webrtc";

export function toolMetadata(
  title: string,
  description: string,
  path: ToolPath,
): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      type: "website",
      images: ["/og-image.png"],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/og-image.png"],
    },
  };
}

export async function ToolPage({
  title,
  description,
  path,
  children,
}: {
  title: string;
  description: string;
  path: ToolPath;
  children: ReactNode;
}) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const schema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: title,
    description,
    url: new URL(path, getSiteUrl()).toString(),
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
  }).replace(/</g, "\\u003c");
  return (
    <>
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: schema }}
      />
      <ConsentExperience>
        <section className={styles.page}>
          <h1>{title}</h1>
          <p className={styles.intro}>{description}</p>
          {children}
          <nav className={styles.links} aria-label="Diagnostic tools">
            <Link
              href="/tools/ip-lookup"
              aria-current={path === "/tools/ip-lookup" ? "page" : undefined}
            >
              IP lookup
            </Link>
            <Link
              href="/tools/dns-lookup"
              aria-current={path === "/tools/dns-lookup" ? "page" : undefined}
            >
              DNS lookup
            </Link>
            <Link
              href="/tools/subnet-calculator"
              aria-current={path === "/tools/subnet-calculator" ? "page" : undefined}
            >
              Subnet calculator
            </Link>
            <Link
              href="/tools/privacy-webrtc"
              aria-current={path === "/tools/privacy-webrtc" ? "page" : undefined}
            >
              Privacy and WebRTC
            </Link>
            <Link href="/">Return to checker</Link>
          </nav>
        </section>
      </ConsentExperience>
    </>
  );
}
