import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { VisitorTrackingProvider } from "@/components/visitor-tracking-provider";
import {
  CONSENT_COOKIE_NAME,
  CONSENT_SIGNATURE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  hasValidConsent,
} from "@/lib/request-security";
import { getSiteUrl } from "@/lib/site-url";
import { inter } from "./fonts";
import "./globals.css";

const siteUrl = getSiteUrl();
const siteName = "User-Agent";
const siteDescription =
  "Check your public IP address, browser, operating system and device details in one place.";

export const metadata: Metadata = {
  metadataBase: siteUrl,
  applicationName: siteName,
  title: { default: "User-Agent | IP & Browser Checker", template: `%s | ${siteName}` },
  description: siteDescription,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName,
    title: "User-Agent | IP & Browser Checker",
    description: siteDescription,
    url: "/",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "User-Agent IP and browser checker",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "User-Agent | IP & Browser Checker",
    description: siteDescription,
    images: ["/og-image.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", type: "image/x-icon" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "darkslategray",
};

type StructuredDataProps = { nonce?: string };
type RootLayoutProps = Readonly<{ children: ReactNode }>;

function serializeJsonLd(value: Record<string, string>): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function StructuredData({ nonce }: StructuredDataProps) {
  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: siteName,
    url: siteUrl.toString(),
    email: "karn.sudipto@gmail.com",
  };
  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteName,
    url: siteUrl.toString(),
    description: siteDescription,
  };

  return (
    <>
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(organizationSchema) }}
      />
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteSchema) }}
      />
    </>
  );
}

export default async function RootLayout({ children }: RootLayoutProps) {
  const requestHeaders = await headers();
  const cookieStore = await cookies();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  const initialConsent = hasValidConsent(
    cookieStore.get(CONSENT_COOKIE_NAME)?.value,
    cookieStore.get(CONSENT_SIGNATURE_COOKIE_NAME)?.value,
    cookieStore.get(SESSION_COOKIE_NAME)?.value,
  );

  return (
    <html lang="en" className={inter.variable}>
      <body>
        <VisitorTrackingProvider initialConsent={initialConsent}>
          <div className="site-shell">
            <a className="skip-link" href="#main-content">
              Skip to content
            </a>
            <SiteHeader />
            <main className="site-main" id="main-content" tabIndex={-1}>
              {children}
            </main>
            <SiteFooter />
          </div>
        </VisitorTrackingProvider>
        <StructuredData nonce={nonce} />
      </body>
    </html>
  );
}
