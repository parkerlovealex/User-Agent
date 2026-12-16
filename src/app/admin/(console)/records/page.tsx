import Link from "next/link";
import { Filter, Download, Search } from "lucide-react";
import { listRecords, pageSize } from "@/lib/admin-data";
import { filtersList, pageParams, recordFilter } from "@/lib/admin-filters";
import { linkOptions } from "@/lib/smartlinks";
import { requireAdmin } from "@/lib/require-admin";
import { dateTime } from "@/lib/display";
import { resolution } from "@/lib/device-fields";
export const metadata = { title: "Device records" };
export default async function Records({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = pageParams(await searchParams),
    page = Math.max(
      1,
      Math.min(1_000_000, parseInt(params.get("page") ?? "1", 10) || 1),
    );
  const links = await linkOptions();
  let invalid = "",
    filter;
  try {
    filter = recordFilter(params);
  } catch (error) {
    invalid = (error as Error).message;
  }
  const { records, total } = filter
    ? await listRecords(filter, page)
    : { records: [], total: 0 };
  const get = (key: string) => params.get(key) ?? "";
  function pageHref(n: number) {
    const p = new URLSearchParams(params);
    p.set("page", String(n));
    return { pathname: "/admin/records" as const, query: Object.fromEntries(p) };
  }
  function exp(format: string) {
    const p = new URLSearchParams(params);
    p.delete("page");
    p.set("format", format);
    return `/api/admin/export?${p}`;
  }
  const activeFilters =
    Object.keys(filtersList).some((k) => get(k)) || get("from") || get("to");
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Visits</h1>
        </div>
        {!invalid && (
          <div className="actions">
            <a className="button secondary compact" href={exp("csv")}>
              <Download size={16} />
              CSV
            </a>
            <a className="button secondary compact" href={exp("json")}>
              <Download size={16} />
              JSON
            </a>
          </div>
        )}
      </header>
      <form key={params.toString()} className="panel filters" action="/admin/records">
        <div className="filter-line">
          <label>
            Search records
            <input
              type="search"
              name="q"
              maxLength={200}
              defaultValue={get("q")}
              placeholder="Record ID, browser, model…"
            />
          </label>
          <label>
            Smartlink
            <select name="smartlink" defaultValue={get("smartlink")}>
              <option value="">All Smartlinks</option>
              {links.map((l) => (
                <option value={l.id} key={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="filter-line">
          <label>
            Visit type
            <select name="decision" defaultValue={get("decision")}>
              <option value="">All visit types</option>
              <option value="accepted">Full browser</option>
              <option value="declined">Cancelled</option>
              <option value="server_only">Server-only (no client payload)</option>
            </select>
          </label>
          <label>
            Risk level
            <select name="risk" defaultValue={get("risk")}>
              <option value="">All risk levels</option>
              {["Low", "Medium", "High", "Critical"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <details open={Boolean(activeFilters)}>
          <summary>
            <Filter size={16} /> More filters
          </summary>
          <div className="filter-grid">
            {Object.entries(filtersList).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  name={key}
                  defaultValue={get(key)}
                  maxLength={200}
                  placeholder={
                    key === "screen"
                      ? "1920 × 1080"
                      : key === "ram"
                        ? "8"
                        : "Exact value"
                  }
                />
              </label>
            ))}
            <label>
              From (UTC)
              <input type="date" name="from" defaultValue={get("from")} />
            </label>
            <label>
              Through (UTC)
              <input type="date" name="to" defaultValue={get("to")} />
            </label>
          </div>
        </details>
        <div className="actions">
          <button className="button compact">
            <Search size={16} />
            Apply filters
          </button>
          <Link className="text-button" href="/admin/records">
            Clear
          </Link>
        </div>
      </form>
      {invalid ? (
        <p role="alert" className="error">
          {invalid}
        </p>
      ) : (
        <>
          <div className="list-heading">
            <h2>Matching records</h2>
            <span className="count">{total}</span>
          </div>
          {records.length ? (
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Device records table"
            >
              <table>
                <thead>
                  <tr>
                    {[
                      "Record ID",
                      "Date (UTC)",
                      "Smartlink",
                      "Source",
                      "Visit type",
                      "Trust",
                      "Risk",
                      "Returning device",
                      "v2 shadow candidate",
                      "Trust rules",
                      "Browser",
                      "Version",
                      "App",
                      "OS",
                      "Device",
                      "Brand",
                      "Model",
                      "RAM (GiB)",
                      "Screen (CSS px)",
                    ].map((s) => (
                      <th key={s} scope="col">
                        {s}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link
                          className="record-id"
                          title={r.id}
                          aria-label={`Open record ${r.id}`}
                          href={`/admin/records/${r.id}`}
                        >
                          {r.id.slice(0, 8)}…
                        </Link>
                      </td>
                      <td>{dateTime(r.clicked_at)}</td>
                      {[
                        r.smartlink_name,
                        r.smartlink_source === "public_shortener"
                          ? "Public shortener"
                          : "Admin-created",
                        r.consent_status === "accepted"
                          ? "Full browser"
                          : r.consent_status === "declined"
                            ? "Cancelled"
                            : "Server-only",
                        r.trust_score,
                        r.risk_level,
                        r.consent_status === "server_only"
                          ? "Unavailable"
                          : r.fingerprint_hash
                            ? r.duplicate_device
                              ? "Yes"
                              : "No"
                            : "—",
                        r.consent_status === "server_only"
                          ? "Not collected (no client payload)"
                          : r.fingerprint_v2_version === null
                            ? "Not evaluated"
                          : !r.fingerprint_v2_available
                            ? "Insufficient signals"
                            : r.fingerprint_v2_duplicate_candidate
                              ? `Candidate (${r.fingerprint_v2_match_count})`
                              : "No candidate",
                        r.consent_status === "server_only"
                          ? "Not scored"
                          : r.trust_score_version ?? "Legacy",
                        r.browser_name,
                        r.browser_version,
                        r.application_name,
                        r.operating_system,
                        r.device_type,
                        r.manufacturer,
                        r.device_model,
                        r.device_memory_estimate,
                        resolution(r.screen_width, r.screen_height),
                      ].map((v, i) => (
                        <td key={i}>{String(v ?? "—")}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="panel empty">No records match this selection.</div>
          )}
          {(total > pageSize || page > 1) && (
            <nav className="pagination" aria-label="Record pages">
              {page > 1 && <Link href={pageHref(page - 1)}>Previous</Link>}
              <span>
                Page {page} of {Math.max(1, Math.ceil(total / pageSize))}
              </span>
              {page * pageSize < total && <Link href={pageHref(page + 1)}>Next</Link>}
            </nav>
          )}
        </>
      )}
    </>
  );
}
