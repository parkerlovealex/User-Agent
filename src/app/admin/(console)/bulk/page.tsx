import { requireAdmin } from "@/lib/require-admin";
import { BulkImport } from "@/components/bulk-import";

export const metadata = { title: "Bulk Operations" };

export default async function BulkPage() {
  await requireAdmin();
  return (
    <>
      <header className="page-heading">
        <h1>Bulk Operations</h1>
      </header>
      <section className="panel form-stack">
        <h2>Batch URL import</h2>
        <p className="muted">
          Import up to 5,000 public short URLs per job using pasted URLs, CSV or XLSX.
          Jobs process in bounded batches, preserve row-level results and support safe
          retry, cancellation and failed-row export.
        </p>
        <BulkImport />
      </section>
    </>
  );
}
