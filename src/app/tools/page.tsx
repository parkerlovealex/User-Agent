import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { LinkTools } from "@/components/link-tools";
export const metadata: Metadata = {
  title: "Link Tools",
  description: "Browser-local URL utilities and SSRF-protected remote URL inspection.",
};
export default function ToolsPage() {
  return (
    <main className="public-page">
      <header className="public-header">
        <Link href="/" aria-label="Smartlink home">
          <Brand />
        </Link>
        <Link href="/privacy">Privacy Policy</Link>
      </header>
      <section className="home-intro">
        <p className="eyebrow">Public utilities</p>
        <h1>Link Tools</h1>
        <p className="home-lede">
          Local parsers run in your browser. Remote inspection makes bounded requests to
          the public URL you submit, with private-network and unsafe-redirect
          protections. No third-party reputation provider is used and no device
          intelligence is collected.
        </p>
      </section>
      <LinkTools />
    </main>
  );
}
