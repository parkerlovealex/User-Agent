import Link from "next/link";
import { LinkEditor } from "@/components/link-editor";
import { CopyValue, DeleteButton } from "@/components/actions";
import { listLinks } from "@/lib/smartlinks";
import { requireAdmin } from "@/lib/require-admin";
import { getSiteUrl } from "@/lib/site-url";
import { dateTime } from "@/lib/display";
function percentage(part: number, total: number) {
  return total ? ((100 * part) / total).toFixed(1) + "%" : "—";
}
export const metadata = { title: "Smartlinks" };
export default async function Links() {
  await requireAdmin();
  const links = await listLinks(),
    origin = getSiteUrl();
  return (
    <>
      <header className="page-heading">
        <h1>Smartlinks</h1>
        <div className="actions">
          <Link className="button secondary compact" href="/admin/reports">
            Abuse reports
          </Link>
          <LinkEditor />
        </div>
      </header>
      <div className="list-heading">
        <h2>Your Smartlinks</h2>
        <span className="count">{links.length}</span>
      </div>
      {links.length === 0 ? (
        <div className="panel empty">Your first Smartlink will appear here.</div>
      ) : (
        <div className="link-list">
          {links.map((link) => {
            const url = new URL(
              link.source === "public_shortener" ? `/${link.slug}` : `/s/${link.slug}`,
              origin,
            ).href;
            return (
              <article key={link.id} className="panel link-card">
                <div className="list-heading">
                  <div className="link-title">
                    <h3>{link.name}</h3>
                    <span className="small muted">
                      {link.source === "public_shortener"
                        ? `Public shortener${
                            link.internal_number
                              ? ` · Internal #${link.internal_number}`
                              : ""
                          }`
                        : "Admin-created"}
                    </span>
                  </div>
                  <div className="actions">
                    <span className={`pill ${link.status}`}>{link.status}</span>
                    {link.is_custom_alias && (
                      <span className="count">Custom alias</span>
                    )}
                  </div>
                </div>
                <dl className="link-values">
                  <div>
                    <dt>Smartlink URL</dt>
                    <dd>
                      <code>{url}</code>{" "}
                      <CopyValue value={url} label="Copy Smartlink URL" iconOnly />
                    </dd>
                  </div>
                  <div>
                    <dt>Destination</dt>
                    <dd>{link.destination_url}</dd>
                  </div>
                  <div>
                    <dt>
                      {link.source === "public_shortener"
                        ? "Cancel destination"
                        : "Cancel fallback"}
                    </dt>
                    <dd>{link.fallback_url}</dd>
                  </div>
                </dl>
                <div className="link-stats">
                  <span>
                    <b>{link.records}</b> visits
                  </span>
                  <span>
                    <b>{link.week}</b> in 7 days
                  </span>
                  <span>
                    Full browser <b>{percentage(link.consented, link.records)}</b>
                  </span>
                  <span>
                    Cancelled <b>{percentage(link.declined, link.records)}</b>
                  </span>
                  <span>
                    Server-only <b>{link.serverOnly}</b>
                  </span>
                  <span>
                    Unique devices <b>{link.devices}</b>
                  </span>
                  <span title="Returning visits divided by fingerprinted visits">
                    Duplicate rate{" "}
                    <b>{percentage(link.duplicates, link.fingerprinted)}</b>
                  </span>
                  <span>
                    Average trust <b>{link.mean_trust ?? "—"}</b>
                  </span>
                  <span>
                    Last visit <b>{link.latest ? dateTime(link.latest) : "—"}</b>
                  </span>
                  <span>
                    Created <b>{dateTime(link.created_at)}</b>
                  </span>
                </div>
                <div className="actions">
                  <a
                    className="button secondary compact"
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open short URL
                  </a>
                  <Link
                    className="button secondary compact"
                    href={{ pathname: "/admin/records", query: { smartlink: link.id } }}
                  >
                    View records
                  </Link>
                  <LinkEditor
                    link={{
                      id: link.id,
                      name: link.name,
                      destination_url: link.destination_url,
                      fallback_url: link.fallback_url,
                      status: link.status,
                      source: link.source,
                    }}
                  />
                  <DeleteButton
                    path={`/api/admin/smartlinks/${link.id}`}
                    message={`Delete “${link.name}” and all of its device records?`}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
