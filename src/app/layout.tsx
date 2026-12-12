import type { Metadata } from "next";
import { inter } from "./fonts";
import "./globals.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "Smartlink · CPA Operations", template: "%s · Smartlink" },
  description: "Internal Smartlink device intelligence.",
  robots: { index: false, follow: false },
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
