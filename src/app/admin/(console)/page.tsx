import Link from "next/link";
import { dateTime } from "@/lib/display";
import { ArrowUpRight, Link2, Database } from "lucide-react";
import { dashboard, distributions } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/require-admin";
export const metadata = { title: "Dashboard" };
export default async function Dashboard() {
  await requireAdmin();
  const { totals, groups, recent } = await dashboard();
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Dashboard</h1>
        </div>
        <Link className="button" href="/admin/smartlinks">
          Manage Smartlinks <ArrowUpRight size={16} />
        </Link>
      </header>
      <div className="metric-grid">
        <article className="metric">
          <Database size={20} />
          <h2>Consented records</h2>
          <strong>{totals.records.toLocaleString("en-US")}</strong>
          <Link href="/admin/records">
            View records <ArrowUpRight size={14} />
          </Link>
        </article>
        <article className="metric">
          <Link2 size={20} />
          <h2>Active Smartlinks</h2>
          <strong>{totals.active.toLocaleString("en-US")}</strong>
          <Link href="/admin/smartlinks">
            View Smartlinks <ArrowUpRight size={14} />
          </Link>
        </article>
        {(
          [
            ["Total Smartlinks", totals.links],
            ["Total visits", totals.visits],
            ["Declined visits", totals.declined],
            ["Unique devices", totals.devices],
            ["Duplicate visits", totals.duplicates],
            ["High or critical risk", totals.high_risk],
            ["Today (UTC)", totals.today],
            ["Last 7 days", totals.week],
            ["Last 30 days", totals.month],
          ] as const
        ).map(([label, value]) => (
          <article key={label} className="metric">
            <h2>{label}</h2>
            <strong>{value.toLocaleString("en-US")}</strong>
          </article>
        ))}
      </div>
      <section>
        <h2 className="section-title">Recent activity</h2>
        {recent.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Time (UTC)</th>
                  <th>Smartlink</th>
                  <th>Choice</th>
                  <th>Trust / risk</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/records/${r.id}`}>
                        {dateTime(r.clicked_at)}
                      </Link>
                    </td>
                    <td>{r.smartlink_name}</td>
                    <td>{r.consent_status}</td>
                    <td>
                      {r.trust_score === null
                        ? "—"
                        : `${r.trust_score} / ${r.risk_level}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No visits recorded yet.</p>
        )}
      </section>
      <h2 className="section-title">Device distributions</h2>
      <div className="distribution-grid">
        {Object.entries(distributions).map(([key, title]) => {
          const items = groups.filter((i) => i.dimension === key);
          return (
            <article key={key} className="panel distribution">
              <h3>{title}</h3>
              {items.length === 0 ? (
                <p className="muted small">No consented records yet.</p>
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
                        max={totals.records}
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
