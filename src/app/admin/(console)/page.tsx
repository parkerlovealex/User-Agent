import Link from "next/link";
import { ArrowUpRight, Database, Link2, ShieldAlert } from "lucide-react";
import { dateTime } from "@/lib/display";
import { dashboard, distributions } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/require-admin";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  await requireAdmin();
  const { totals, groups, recent } = await dashboard();
  const candidateRate =
    totals.v2_available > 0
      ? `${((totals.v2_candidates / totals.v2_available) * 100).toFixed(1)}%`
      : "Not yet measurable";
  const agreementRate =
    totals.v1_v2_comparable > 0
      ? `${((totals.v1_v2_agree / totals.v1_v2_comparable) * 100).toFixed(1)}%`
      : "Not yet measurable";

  const metrics = [
    ["Total links", totals.links],
    ["Admin-created links", totals.admin_links],
    ["Public short URLs", totals.public_links],
    ["Active links", totals.active],
    ["Disabled links", totals.disabled],
    ["Total visits", totals.visits],
    ["Full browser visits", totals.records],
    ["Cancelled visits", totals.declined],
    ["Server-only visits", totals.server_only],
    ["Unique devices", totals.devices],
    ["Duplicate visits", totals.duplicates],
    ["High or critical risk", totals.high_risk],
    ["Pending abuse reports", totals.pending_reports],
    ["Links created today", totals.links_today],
    ["Links created this week", totals.links_week],
    ["Visits in last 30 days", totals.month],
  ] as const;
  const platformMetrics: Array<[string, string | number]> = [
    ["Expired links", totals.expired_links],
    ["Archived links", totals.archived_links],
    ["Completed visits", totals.completed_visits],
    ["QR-attributed completed visits", totals.qr_completed_visits],
    ["QR codes created", totals.qr_created],
    ["QR downloads", totals.qr_downloads],
    ["Public creations today", totals.public_creations_today],
    ["Bulk import jobs", totals.bulk_import_jobs],
    ["Bulk jobs in progress", totals.bulk_jobs_active],
    ["Suspicious / quarantined links", totals.suspicious_links],
    ["Security events (90 days)", totals.security_events],
    ["Database health", totals.database_healthy === 1 ? "Connected" : "Check required"],
    [
      "Database size",
      `${(Number(totals.database_bytes) / (1024 * 1024)).toFixed(1)} MB`,
    ],
  ];

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p className="small muted">Current retained Smartlink activity.</p>
        </div>
        <Link className="button" href="/admin/smartlinks">
          Manage links <ArrowUpRight size={16} aria-hidden />
        </Link>
      </header>

      <div className="metric-grid dashboard-metrics">
        {metrics.map(([label, value], index) => (
          <article className="metric" key={label}>
            {index === 5 && <Database size={20} aria-hidden />}
            {index === 3 && <Link2 size={20} aria-hidden />}
            {index === 10 && <ShieldAlert size={20} aria-hidden />}
            <h2>{label}</h2>
            <strong>{value.toLocaleString("en-US")}</strong>
          </article>
        ))}
      </div>

      <section className="panel form-stack">
        <h2>Platform operations</h2>
        <div className="metric-grid dashboard-platform-metrics">
          {platformMetrics.map(([label, value]) => (
            <article className="metric" key={label}>
              <h3>{label}</h3>
              <strong>
                {typeof value === "number" ? value.toLocaleString("en-US") : value}
              </strong>
            </article>
          ))}
        </div>
      </section>

      <section className="panel slug-capacity">
        <div>
          <h2>Automatic short-code capacity</h2>
          <p className="small muted">
            Remaining four-character combinations after current automatic-format codes.
            Custom aliases do not increase this pool.
          </p>
        </div>
        <strong>{totals.remaining_slug_capacity.toLocaleString("en-US")}</strong>
      </section>

      <section className="panel wide comparison-panel">
        <h2>Fingerprint v2 shadow comparison</h2>
        <p className="small muted">
          Fingerprint v2 is observational only. Fingerprint v1 remains the production
          duplicate-detection decision.
        </p>
        <div className="metric-grid comparison-grid">
          {(
            [
              ["v2 evaluated", totals.v2_evaluated.toLocaleString("en-US")],
              ["v2 available", totals.v2_available.toLocaleString("en-US")],
              [
                "v2 duplicate candidates (estimate)",
                totals.v2_candidates.toLocaleString("en-US"),
              ],
              ["v2 candidate rate", candidateRate],
              [
                "Comparable v1/v2 visits",
                totals.v1_v2_comparable.toLocaleString("en-US"),
              ],
              ["v1/v2 decision agreement", agreementRate],
            ] as const
          ).map(([label, value]) => (
            <article className="metric" key={label}>
              <h3>{label}</h3>
              <strong>{value}</strong>
            </article>
          ))}
        </div>
      </section>

      <section>
        <h2 className="section-title">Recent activity</h2>
        {recent.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Time (UTC)</th>
                  <th>Link</th>
                  <th>Source</th>
                  <th>Visit type</th>
                  <th>Trust / risk</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <a href={`/admin/records/${record.id}`}>
                        {dateTime(record.clicked_at)}
                      </a>
                    </td>
                    <td>{record.smartlink_name}</td>
                    <td>
                      {record.smartlink_source === "public_shortener"
                        ? "Public shortener"
                        : "Admin-created"}
                    </td>
                    <td>
                      {record.consent_status === "accepted"
                        ? "Full browser"
                        : record.consent_status === "declined"
                          ? "Cancelled"
                          : "Server-only"}
                    </td>
                    <td>
                      {record.trust_score === null
                        ? "—"
                        : `${record.trust_score} / ${record.risk_level}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="panel empty">No visits recorded yet.</p>
        )}
      </section>

      <h2 className="section-title">Device distributions</h2>
      <div className="distribution-grid">
        {Object.entries(distributions).map(([key, title]) => {
          const items = groups.filter((item) => item.dimension === key);
          return (
            <article key={key} className="panel distribution">
              <h3>{title}</h3>
              {items.length === 0 ? (
                <p className="muted small">No collected visit records yet.</p>
              ) : (
                <ul>
                  {items.map((row) => (
                    <li key={row.label}>
                      <div>
                        <span>{row.label}</span>
                        <strong>{row.count}</strong>
                      </div>
                      <progress
                        aria-label={`${row.label} share`}
                        value={row.count}
                        max={totals.records + totals.server_only}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}
