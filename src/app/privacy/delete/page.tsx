import Link from "next/link";
import { Brand } from "@/components/brand";
import { DeletionRequestForm } from "@/components/deletion-request-form";

export const metadata = {
  title: "Request data deletion",
  description: "Request review and deletion of retained Smartlink visit data.",
};

export default function DataDeletionPage() {
  return (
    <main className="public-page">
      <header className="public-header">
        <Link href="/" aria-label="Smartlink home">
          <Brand />
        </Link>
        <Link href="/privacy">Privacy Policy</Link>
      </header>
      <section className="home-intro">
        <p className="eyebrow">Privacy request</p>
        <h1>Request data deletion</h1>
        <p className="home-lede">
          Submit a request to review and delete retained Smartlink visit data associated
          with this browser. If the first-party Smartlink cookie is available, the
          server can identify records grouped to it. Otherwise the owner must verify the
          request and identify the relevant records manually.
        </p>
      </section>
      <DeletionRequestForm />
    </main>
  );
}
