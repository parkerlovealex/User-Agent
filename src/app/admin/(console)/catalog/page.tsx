import Link from "next/link";
import { requireAdmin } from "@/lib/require-admin";
import {
  catalogPageSize,
  listDeviceCatalog,
  normalizeCatalogSearch,
} from "@/lib/device-catalog";
import { pageNumber } from "@/lib/device-admin";
import { catalogSections } from "@/lib/device-catalog-fields";
import { dateTime } from "@/lib/display";

export const metadata = { title: "Device catalog" };

function exportHref(format: "json" | "csv", section = "all") {
  return `/api/admin/catalog/export?format=${format}&section=${section}`;
}

function catalogRecordHref(modelCode: string): string {
  return `/admin/catalog/${encodeURIComponent(modelCode)}`;
}

export default async function DeviceCatalog({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  let q = "";
  try {
    q = normalizeCatalogSearch(params.q);
  } catch {
    return (
      <>
        <h1>Device catalog</h1>
        <p role="alert">Invalid model-code search.</p>
        <Link href="/admin/catalog">Clear search</Link>
      </>
    );
  }
  const page = pageNumber(params.page);
  const result = await listDeviceCatalog(q, page);
  const pageHref = (n: number): string =>
    `/admin/catalog?${new URLSearchParams({
      ...(q ? { q } : {}),
      page: String(n),
    }).toString()}`;

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Device catalog</h1>
          <p className="small muted">
            Model-code keyed catalogue. Empty fields are intentional until reliable
            evidence is available.
          </p>
        </div>
        <div className="actions">
          <Link className="button compact secondary" href="/admin/catalog/research">
            Research &amp; review
          </Link>
          <a className="button compact" href={exportHref("json")}>
            Export all JSON
          </a>
          <a className="button compact secondary" href={exportHref("csv")}>
            Export all CSV
          </a>
        </div>
      </header>
      <section className="panel">
        <form action="/admin/catalog" className="filter-line">
          <label>
            Search model code / brand / device name
            <input
              type="search"
              name="q"
              maxLength={80}
              defaultValue={q}
              placeholder="e.g. SM-S928B"
            />
          </label>
          <button className="button compact">Search</button>
          <Link href="/admin/catalog">Clear</Link>
        </form>
        <div className="list-heading">
          <h2>Catalog records</h2>
          <span className="count">{result.total}</span>
        </div>
        {result.devices.length ? (
          <div
            className="table-scroll"
            role="region"
            aria-label="Device catalog records"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th>Model code</th>
                  <th>Brand</th>
                  <th>Device name</th>
                  <th>Completeness</th>
                  <th>Missing fields</th>
                  <th>Capture sessions</th>
                  <th>Last observed (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {result.devices.map((device) => (
                  <tr key={device.model_code}>
                    <td>
                      <a href={catalogRecordHref(device.model_code)}>
                        {device.model_code}
                      </a>
                    </td>
                    <td>{device.brand ?? "—"}</td>
                    <td>{device.device_name ?? "—"}</td>
                    <td>{Number(device.completeness_score).toFixed(2)}%</td>
                    <td>{device.missing_fields.length}</td>
                    <td>
                      {device.strict_bound_sessions}/{device.active_capture_sessions}{" "}
                      strict
                    </td>
                    <td>{dateTime(device.last_seen_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">
            No model-code catalog entries yet. A row is created only when a consented
            visit exposes a recognized model-code token.
          </p>
        )}
        {(page > 1 || result.total > catalogPageSize) && (
          <nav className="pagination" aria-label="Catalog pages">
            {page > 1 && <a href={pageHref(page - 1)}>Previous</a>}
            <span>
              Page {page} of {Math.max(1, Math.ceil(result.total / catalogPageSize))}
            </span>
            {page * catalogPageSize < result.total && (
              <a href={pageHref(page + 1)}>Next</a>
            )}
          </nav>
        )}
      </section>
      <section className="panel">
        <h2>Section-wise exports</h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Section</th>
                <th>JSON</th>
                <th>CSV</th>
              </tr>
            </thead>
            <tbody>
              {catalogSections.map((section) => (
                <tr key={section.key}>
                  <td>{section.title}</td>
                  <td>
                    <a href={exportHref("json", section.key)}>Download JSON</a>
                  </td>
                  <td>
                    <a href={exportHref("csv", section.key)}>Download CSV</a>
                  </td>
                </tr>
              ))}
              <tr>
                <td>Proof fields</td>
                <td>
                  <a href={exportHref("json", "proof")}>Download JSON</a>
                </td>
                <td>
                  <a href={exportHref("csv", "proof")}>Download CSV</a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
