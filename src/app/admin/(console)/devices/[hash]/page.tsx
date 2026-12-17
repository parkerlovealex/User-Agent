import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/require-admin";
import { validFingerprint, deviceDetail, pageNumber } from "@/lib/device-admin";
import { pageSize } from "@/lib/admin-data";
import { dateTime } from "@/lib/display";
import { CopyValue, DeleteButton } from "@/components/actions";
import { VisitEvidence } from "@/components/visit-evidence";

export const metadata = { title: "Device detail" };
export default async function Device({
  params,
  searchParams,
}: {
  params: Promise<{ hash: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  await requireAdmin();
  const { hash } = await params;
  if (!validFingerprint(hash)) notFound();
  const page = pageNumber((await searchParams).page);
  const info = await deviceDetail(hash, page);
  if (!info) notFound();
  const { latest, ips, links, history } = info;
  return (
    <>
      <Link className="back-link" href="/admin/devices">
        Back to devices
      </Link>
      <header className="page-heading">
        <div>
          <p className="eyebrow">
            {latest.visits > 1
              ? "Returning visitor / device group"
              : "One retained visit"}
          </p>
          <h1>Visitor / device detail</h1>
          <p className="small muted">Grouping method: {info.groupingMethod}</p>
        </div>
        <div className="actions">
          <CopyValue value={hash} label="Copy group key" />
          <DeleteButton
            path={`/api/admin/devices/${hash}`}
            returnTo="/admin/devices"
            message="Permanently delete every visit in this visitor or device group across all Smartlinks?"
          />
        </div>
      </header>
      <div className="detail-grid">
        <section className="panel wide">
          <h2>{info.groupingMethod}</h2>
          <code>{hash}</code>
          <dl>
            {Object.entries({
              "First seen": dateTime(latest.first_seen),
              "Last seen": dateTime(latest.last_seen),
              Visits: latest.visits,
              "Fingerprint v2":
                latest.consent_status === "server_only"
                  ? "Not collected (no client payload)"
                  : latest.fingerprint_v2_version === null
                    ? "Not evaluated (historical visit)"
                    : latest.fingerprint_v2_available
                      ? "Available in shadow mode"
                      : "Insufficient supported signals",
              "v2 candidate":
                latest.fingerprint_v2_version !== "v2"
                  ? "Not evaluated"
                  : !latest.fingerprint_v2_available
                    ? "Insufficient supported signals"
                    : latest.fingerprint_v2_duplicate_candidate
                      ? "Candidate"
                      : "No earlier candidate match",
              "v2 prior matches": latest.fingerprint_v2_match_count,
              "v2 signal groups available": latest.fingerprint_v2_signal_count,
            }).map(([label, value]) => (
              <div className="detail-row" key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="panel">
          <h2>Smartlinks used</h2>
          <dl>
            {links.map((l) => (
              <div className="detail-row" key={l.id}>
                <dt>{l.name}</dt>
                <dd>{l.visits}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="panel">
          <h2>IP history</h2>
          {ips.length ? (
            <dl>
              {ips.map((ip) => (
                <div className="detail-row" key={ip.address}>
                  <dt>{ip.address}</dt>
                  <dd>
                    {ip.visits} · {dateTime(ip.first_seen)} – {dateTime(ip.last_seen)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>No IP addresses recorded.</p>
          )}
        </section>
      </div>
      <div className="list-heading">
        <h2>Visit history</h2>
        <span className="count">{latest.visits}</span>
      </div>
      <div
        className="table-scroll"
        role="region"
        aria-label="Visit history"
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th>Visit (UTC)</th>
              <th>Visit type</th>
              <th>Smartlink</th>
              <th>v2 shadow comparison</th>
              <th>Trust / risk</th>
            </tr>
          </thead>
          <tbody>
            {history.map((v) => (
              <tr key={v.id}>
                <td>
                  <a href={`/admin/records/${v.id}`}>{dateTime(v.clicked_at)}</a>
                </td>
                <td>
                  {v.consent_status === "accepted"
                    ? "Full browser"
                    : v.consent_status === "declined"
                      ? "Cancelled"
                      : "Server-only"}
                </td>
                <td>{v.smartlink_name}</td>
                <td>
                  {v.consent_status === "server_only"
                    ? "Not collected (no client payload)"
                    : v.fingerprint_v2_version !== "v2"
                      ? "Not evaluated"
                      : !v.fingerprint_v2_available
                        ? "Insufficient signals"
                        : v.fingerprint_v2_duplicate_candidate
                          ? `Candidate (${v.fingerprint_v2_match_count})`
                          : "No candidate"}
                </td>
                <td>
                  {v.trust_score === null
                    ? "Not scored"
                    : `${v.trust_score} / ${v.risk_level} · ${v.trust_score_version ?? "Legacy"}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(page > 1 || latest.visits > pageSize) && (
        <nav className="pagination" aria-label="Visit history pages">
          {page > 1 && <a href={`/admin/devices/${hash}?page=${page - 1}`}>Previous</a>}
          <span>
            Page {page} of {Math.ceil(latest.visits / pageSize)}
          </span>
          {page * pageSize < latest.visits && (
            <a href={`/admin/devices/${hash}?page=${page + 1}`}>Next</a>
          )}
        </nav>
      )}
      <div className="list-heading">
        <h2>Latest visit</h2>
      </div>
      <div className="detail-grid">
        <VisitEvidence record={latest} />
      </div>
    </>
  );
}
