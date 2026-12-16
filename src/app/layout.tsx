import type { Metadata } from "next";
import { inter } from "./fonts";
import "./globals.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "Smartlink — User-Agent checker and URL shortener",
    template: "%s · Smartlink",
  },
  description: "Check request details and create short URLs without an account.",
  robots: { index: true, follow: true },
  icons: { icon: "/favicon.svg" },
  referrer: "no-referrer",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
