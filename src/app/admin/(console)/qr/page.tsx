import { requireAdmin } from "@/lib/require-admin";
import { getDatabase } from "@/lib/database";
import { getSiteUrl } from "@/lib/site-url";
import { QrStudio } from "@/components/qr-studio";
import { QrUtilities } from "@/components/qr-utilities";

export const metadata = { title: "QR Studio" };

export default async function QrStudioPage() {
  await requireAdmin();
  const rows = (await getDatabase().query(
    `SELECT s.id,s.name,s.slug,q.design
     FROM smartlinks s
     LEFT JOIN smartlink_qr_designs q ON q.smartlink_id=s.id
     WHERE s.qr_enabled=true AND s.status='active'
       AND s.archived_at IS NULL AND s.deleted_at IS NULL
     ORDER BY s.is_pinned DESC,s.is_favorite DESC,s.created_at DESC
     LIMIT 500`,
  )) as Array<{ id: string; name: string; slug: string; design: unknown }>;
  const siteUrl = getSiteUrl();
  const links = rows.map((row) => {
    const url = new URL(`/${String(row.slug)}`, siteUrl);
    url.searchParams.set("qr", "1");
    return {
      id: String(row.id),
      name: String(row.name),
      slug: String(row.slug),
      shortUrl: url.href,
      design: row.design,
    };
  });
  const events = await getDatabase().query(
    `SELECT count(*) FILTER (WHERE event_type='created')::int AS created,
       count(*) FILTER (WHERE event_type='downloaded')::int AS downloads,
       count(*) FILTER (WHERE event_type='completed_visit')::int AS completed_visits
     FROM smartlink_qr_events e JOIN smartlinks s ON s.id=e.smartlink_id
     WHERE s.deleted_at IS NULL`,
  );
  return (
    <>
      <header className="page-heading">
        <h1>QR Studio</h1>
      </header>
      <section className="panel form-stack">
        <div className="list-heading">
          <h2>Dynamic QR inventory</h2>
          <span className="pill">{links.length} active links</span>
        </div>
        <p className="muted">
          QR codes encode the existing short URL, not the destination. A destination
          revision therefore does not invalidate printed QR codes. Rendering and exports
          run locally in the browser; uploaded logos are not sent to the server.
        </p>
        <div className="dashboard-metrics">
          <div className="metric">
            <h2>Active QR links</h2>
            <strong>{links.length}</strong>
          </div>
          <div className="metric">
            <h2>QR codes created</h2>
            <strong>{Number(events[0]?.created ?? 0).toLocaleString()}</strong>
          </div>
          <div className="metric">
            <h2>Tracked downloads</h2>
            <strong>{Number(events[0]?.downloads ?? 0).toLocaleString()}</strong>
          </div>
          <div className="metric">
            <h2>QR-attributed completed visits</h2>
            <strong>{Number(events[0]?.completed_visits ?? 0).toLocaleString()}</strong>
          </div>
        </div>
        <QrStudio links={links} />
      </section>
      <QrUtilities />
    </>
  );
}
