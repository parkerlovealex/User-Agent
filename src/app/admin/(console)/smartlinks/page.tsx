import Link from "next/link";
import { LinkEditor } from "@/components/link-editor";
import { LinkLifecycleEditor } from "@/components/link-lifecycle-editor";
import { BulkLinkToolbar } from "@/components/bulk-link-toolbar";
import { CopyValue, DeleteButton } from "@/components/actions";
import { listLinks, type LinkView } from "@/lib/smartlinks";
import { requireAdmin } from "@/lib/require-admin";
import { getSiteUrl } from "@/lib/site-url";
import { dateTime } from "@/lib/display";
function percentage(part: number, total: number) { return total ? ((100 * part) / total).toFixed(1) + "%" : "—"; }
function zonedDate(value: Date | string, timezone: string) { return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: timezone || "UTC" }).format(new Date(value)); }
export const metadata = { title: "Smartlinks" };
export default async function Links({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  const view: LinkView = params.view === "archived" || params.view === "recycle" ? params.view : "active";
  const links = await listLinks(view), origin = getSiteUrl();
  return (
    <>
      <header className="page-heading">
        <div><h1>Smartlinks</h1><p className="muted">Manage destinations, access rules and link lifecycle.</p></div>
        <div className="actions"><Link className="button secondary compact" href="/admin/reports">Abuse reports</Link>{view === "active" ? <LinkEditor /> : null}</div>
      </header>
      <nav className="actions view-tabs" aria-label="Smartlink views">
        <Link className={`button ${view === "active" ? "" : "secondary"} compact`} href="/admin/smartlinks">Active links</Link>
        <Link className={`button ${view === "archived" ? "" : "secondary"} compact`} href="/admin/smartlinks?view=archived">Archived</Link>
        <Link className={`button ${view === "recycle" ? "" : "secondary"} compact`} href="/admin/smartlinks?view=recycle">Recycle bin</Link>
      </nav>
      <div className="list-heading"><h2>{view === "active" ? "Your Smartlinks" : view === "archived" ? "Archived links" : "Recycle bin"}</h2><span className="count">{links.length}</span></div>
      {links.length ? <BulkLinkToolbar view={view} /> : null}
      {links.length === 0 ? <div className="panel empty">{view === "active" ? "Your first Smartlink will appear here." : "No links in this view."}</div> : (
        <div className="link-list">
          {links.map((link) => {
            const url = new URL(link.source === "public_shortener" ? `/${link.slug}` : `/s/${link.slug}`, origin).href;
            const tags = (link as typeof link & { tags?: string[] }).tags ?? [];
            const lifecycleStatus = link.lifecycle_status || link.status;
            return (
              <article key={link.id} className="panel link-card">
                <div className="list-heading">
                  <div className="link-title"><div className="inline-check"><input type="checkbox" name="linkId" value={link.id} form="bulk-links" aria-label={`Select ${link.name}`} /><h3>{link.name}</h3></div>
                    <span className="small muted">{link.source === "public_shortener" ? `Public shortener${link.internal_number ? ` · Internal #${link.internal_number}` : ""}` : "Admin-created"}</span>
                  </div>
                  <div className="actions wrap">
                    <span className={`pill ${lifecycleStatus === "active" || lifecycleStatus === "inactive" ? lifecycleStatus : ""}`}>{lifecycleStatus}</span>
                    {link.archived_at ? <span className="pill">Archived</span> : null}
                    {link.deleted_at ? <span className="pill">Recycled</span> : null}
                    {link.is_favorite ? <span className="count">Favourite</span> : null}
                    {link.is_pinned ? <span className="count">Pinned</span> : null}
                    {link.is_custom_alias ? <span className="count">Custom alias</span> : null}
                  </div>
                </div>
                <dl className="link-values">
                  <div><dt>Smartlink URL</dt><dd><code>{url}</code> <CopyValue value={url} label="Copy Smartlink URL" iconOnly /></dd></div>
                  <div><dt>Destination</dt><dd>{link.destination_url}</dd></div>
                  <div><dt>{link.source === "public_shortener" ? "Cancel destination" : "Cancel fallback"}</dt><dd>{link.fallback_url}</dd></div>
                  <div><dt>Folder / Tags</dt><dd>{(link as typeof link & { folder_name?: string }).folder_name || "Unfiled"}{tags.length ? ` · ${tags.join(", ")}` : ""}</dd></div>
                  <div><dt>Lifecycle</dt><dd>
                    {link.expires_at ? `Expires ${zonedDate(link.expires_at, link.expires_timezone)}` : "No expiration"}
                    {link.scheduled_start_at ? ` · Starts ${zonedDate(link.scheduled_start_at, link.scheduled_timezone)}` : ""}
                    {link.scheduled_end_at ? ` · Ends ${zonedDate(link.scheduled_end_at, link.scheduled_timezone)}` : ""}
                    {link.max_visits ? ` · ${link.notice_openings}/${link.max_visits} openings` : ""}
                    {link.max_completed_visits ? ` · ${link.completed_visits}/${link.max_completed_visits} completed` : ""}
                    {link.single_use ? link.redeemed_at ? ` · Redeemed ${dateTime(link.redeemed_at)}` : " · Single-use available" : ""}
                    {link.password_hash ? " · Password protected" : ""}
                  </dd></div>
                </dl>
                <div className="link-stats">
                  <span><b>{link.notice_openings ?? 0}</b> notice openings</span>
                  <span><b>{link.completed_visits ?? link.records}</b> completed visits</span>
                  <span>Cancelled <b>{percentage(link.cancelled_visits ?? link.declined, link.notice_openings || link.records)}</b> ({(link.cancelled_visits ?? link.declined).toLocaleString("en-US")} visits)</span>
                  <span><b>{link.records}</b> retained records</span>
                  <span><b>{link.week}</b> in 7 days</span>
                  <span>Full browser <b>{percentage(link.consented, link.records)}</b></span>
                  <span>Server-only <b>{link.serverOnly}</b></span>
                  <span>Unique devices <b>{link.devices}</b></span>
                  <span>Duplicate rate <b>{percentage(link.duplicates, link.fingerprinted)}</b></span>
                  <span>Average trust <b>{link.mean_trust ?? "—"}</b></span>
                  <span>Last visit <b>{link.latest ? dateTime(link.latest) : "—"}</b></span>
                  <span>Created <b>{dateTime(link.created_at)}</b></span>
                </div>
                <div className="actions wrap">
                  {!link.deleted_at && !link.archived_at ? <a className="button secondary compact" href={url} target="_blank" rel="noopener noreferrer">Open short URL</a> : null}
                  <Link className="button secondary compact" href={{ pathname: "/admin/records", query: { smartlink: link.id } }}>View records</Link>
                  {!link.deleted_at ? <LinkEditor link={{ id: link.id, name: link.name, destination_url: link.destination_url, fallback_url: link.fallback_url, status: link.status, source: link.source }} /> : null}
                  {!link.deleted_at ? <DeleteButton path={`/api/admin/smartlinks/${link.id}`} message={`Permanently delete “${link.name}” and all of its device records? This cannot be undone.`} /> : null}
                </div>
                <LinkLifecycleEditor key={`${link.id}-${new Date(link.updated_at).getTime()}`} link={{
                  id: link.id, expires_at: link.expires_at, expires_timezone: link.expires_timezone,
                  expiration_message: link.expiration_message, expired_destination: link.expired_destination,
                  scheduled_start_at: link.scheduled_start_at, scheduled_end_at: link.scheduled_end_at,
                  scheduled_timezone: link.scheduled_timezone, max_visits: link.max_visits,
                  max_completed_visits: link.max_completed_visits, usage_limit_destination: link.usage_limit_destination,
                  usage_limit_message: link.usage_limit_message, password_protected: Boolean(link.password_hash),
                  single_use: link.single_use, is_favorite: link.is_favorite, is_pinned: link.is_pinned,
                  folder_name: (link as typeof link & { folder_name?: string }).folder_name,
                  tags, private_notes: link.private_notes, deleted_at: link.deleted_at, archived_at: link.archived_at,
                }} revisions={(link.revisions ?? []) as never} events={(link.lifecycle_events ?? []) as never} />
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
