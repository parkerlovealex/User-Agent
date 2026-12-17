import Link from "next/link";
import { requireAdmin } from "@/lib/require-admin";
import { pageParams } from "@/lib/admin-filters";
import { deviceFilters, listDevices, pageNumber } from "@/lib/device-admin";
import { linkOptions } from "@/lib/smartlinks";
import { dateTime } from "@/lib/display";
import { pageSize } from "@/lib/admin-data";
export const metadata = { title: "Devices" };
export default async function Devices({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = pageParams(await searchParams);
  const get = (key: string) => params.get(key) ?? "";
  const page = pageNumber(get("page"));
  let filters;
  try {
    filters = deviceFilters(params);
  } catch {
    return (
      <>
        <h1>Devices</h1>
        <p role="alert">Invalid device filters.</p>
        <Link href="/admin/devices">Clear filters</Link>
      </>
    );
  }
  const [result, links] = await Promise.all([
    listDevices(filters, page),
    linkOptions(),
  ]);
  const pageHref = (n: number): string => {
    const query = new URLSearchParams(params);
    query.set("page", String(n));
    return `/admin/devices?${query.toString()}`;
  };
  return (
    <>
      <header className="page-heading">
        <h1>Devices</h1>
      </header>
      <form action="/admin/devices" className="panel filters">
        <div className="filter-line">
          <label>
            Search devices
            <input
              name="q"
              type="search"
              maxLength={200}
              defaultValue={get("q")}
              placeholder="Fingerprint, browser, model or Smartlink"
            />
          </label>
          <label>
            Smartlink
            <select name="smartlink" defaultValue={get("smartlink")}>
              <option value="">All Smartlinks</option>
              {links.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="filter-grid">
          <label>
            Latest risk
            <select name="risk" defaultValue={get("risk")}>
              <option value="">All risk levels</option>
              {["Low", "Medium", "High", "Critical"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Visit history
            <select name="repeats" defaultValue={get("repeats")}>
              <option value="">All devices</option>
              <option value="returning">Multiple visits</option>
              <option value="single">One visit</option>
            </select>
          </label>
          <label>
            Sort by
            <select name="sort" defaultValue={get("sort") || "recent"}>
              <option value="recent">Most recently seen</option>
              <option value="first">First seen, oldest first</option>
              <option value="visits">Most visits</option>
              <option value="trust">Lowest trust</option>
            </select>
          </label>
        </div>
        <div className="actions">
          <button className="button compact">Apply filters</button>
          <Link href="/admin/devices">Clear</Link>
        </div>
      </form>
      <div className="list-heading">
        <h2>Matching visitors and devices</h2>
        <span className="count">{result.total}</span>
      </div>
      {result.devices.length ? (
        <div
          className="table-scroll"
          role="region"
          aria-label="Devices table"
          tabIndex={0}
        >
          <table>
            <thead>
              <tr>
                {[
                  "Visitor / device group",
                  "Last seen (UTC)",
                  "Browser / OS",
                  "Model",
                  "Visits",
                  "Smartlinks",
                  "Latest trust / risk",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.devices.map((d) => (
                <tr key={d.group_id}>
                  <td>
                    <a
                      href={`/admin/devices/${d.group_id}`}
                      title={d.group_id}
                    >
                      {d.group_id.slice(0, 17)}…
                      <small>{d.grouping_method}</small>
                    </a>
                  </td>
                  <td>{dateTime(d.last_seen)}</td>
                  <td>
                    {[d.browser_name, d.operating_system].filter(Boolean).join(" / ") ||
                      "—"}
                  </td>
                  <td>{d.device_model ?? "—"}</td>
                  <td>{d.visits}</td>
                  <td>{d.smartlinks}</td>
                  <td>
                    {d.trust_score === null ? "—" : `${d.trust_score} / ${d.risk_level}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="panel empty">No devices match this selection.</p>
      )}
      {(page > 1 || result.total > pageSize) && (
        <nav className="pagination" aria-label="Device pages">
          {page > 1 && <a href={pageHref(page - 1)}>Previous</a>}
          <span>
            Page {page} of {Math.max(1, Math.ceil(result.total / pageSize))}
          </span>
          {page * pageSize < result.total && (
            <a href={pageHref(page + 1)}>Next</a>
          )}
        </nav>
      )}
    </>
  );
}
