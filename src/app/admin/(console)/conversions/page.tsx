import { requireAdmin } from "@/lib/require-admin";
import { getDatabase } from "@/lib/database";
import { ConversionManager } from "@/components/conversion-manager";

type ConversionGoalRow = {
  id: string;
  name: string;
  link_id: string | null;
  currency: string;
  enabled: boolean;
  created_at: Date | string;
  conversions: number;
};

export const metadata = { title: "Conversions" };

export default async function Conversions() {
  await requireAdmin();
  const [goalRows, conversions] = await Promise.all([
    getDatabase()`SELECT g.id,g.name,g.link_id,g.currency,g.enabled,g.created_at,
                         count(c.id)::int AS conversions
                  FROM conversion_goals g
                  LEFT JOIN smartlink_conversions c ON c.goal_id = g.id
                  GROUP BY g.id
                  ORDER BY g.created_at DESC`,
    getDatabase()`SELECT c.id,g.name AS goal,c.link_id,c.click_id,c.value,c.currency,c.converted_at
                  FROM smartlink_conversions c
                  JOIN conversion_goals g ON g.id = c.goal_id
                  ORDER BY c.converted_at DESC LIMIT 200`,
  ]);
  const rows: ConversionGoalRow[] = goalRows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    link_id: row.link_id == null ? null : String(row.link_id),
    currency: String(row.currency),
    enabled: row.enabled === true,
    created_at:
      row.created_at instanceof Date ? row.created_at : String(row.created_at),
    conversions: Number(row.conversions),
  }));

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Conversions</h1>
          <p className="muted">
            Create goals and receive signed server-to-server conversion events.
          </p>
        </div>
        <form action="/api/admin/conversions/export" method="get">
          <button className="button secondary" type="submit">
            Export CSV
          </button>
        </form>
      </header>
      <ConversionManager
        initial={rows.map((row) => ({
          ...row,
          created_at: String(row.created_at),
        }))}
      />
      <section className="panel stack">
        <h2>Recent conversions</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Goal</th>
                <th>Link</th>
                <th>Click</th>
                <th>Value</th>
                <th>Converted</th>
              </tr>
            </thead>
            <tbody>
              {conversions.map((conversion) => (
                <tr key={String(conversion.id)}>
                  <td>{String(conversion.goal)}</td>
                  <td>
                    <code>{String(conversion.link_id)}</code>
                  </td>
                  <td>{conversion.click_id ? String(conversion.click_id) : "—"}</td>
                  <td>
                    {conversion.value === null
                      ? "—"
                      : `${conversion.value} ${conversion.currency}`}
                  </td>
                  <td>{new Date(String(conversion.converted_at)).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {conversions.length === 0 ? (
          <p className="muted">No conversions have been received yet.</p>
        ) : null}
      </section>
    </>
  );
}
