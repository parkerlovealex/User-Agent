import { headers } from "next/headers";
import Link from "next/link";
import { requireAdmin } from "@/lib/require-admin";
import { getDatabase } from "@/lib/database";
import { dateTime } from "@/lib/display";
import { mfaStatus } from "@/lib/admin-mfa";
import { listAdminSessions } from "@/lib/admin-auth";
import { SecurityCenter } from "@/components/security-center";
import { isUuid } from "@/lib/validation";

export const metadata = { title: "Security Center" };

type Search = {
  action?: string;
  administrator?: string;
  link?: string;
  from?: string;
  to?: string;
  security?: string;
  status?: string;
};
type AuditRow = {
  id: number;
  actor_email: string;
  action: string;
  target_smartlink_id: string | null;
  metadata: Record<string, unknown>;
  created_at: Date | string;
};
type SecurityEventRow = {
  id: number;
  event_type: string;
  severity: string;
  created_at: Date | string;
};
type SecurityCheckRow = {
  id: number;
  classification: string;
  provider: string;
  explanation: string;
  checked_at: Date | string;
  name: string | null;
  slug: string | null;
};

export default async function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const admin = await requireAdmin();
  const filters = await searchParams;
  const action = filters.action?.trim().slice(0, 80) || null;
  const administrator = filters.administrator?.trim().slice(0, 254) || null;
  const rawLink = filters.link?.trim() || "";
  const link = rawLink && isUuid(rawLink) ? rawLink : null;
  const from =
    filters.from && !Number.isNaN(Date.parse(filters.from))
      ? new Date(filters.from).toISOString()
      : null;
  const to =
    filters.to && !Number.isNaN(Date.parse(filters.to))
      ? new Date(filters.to).toISOString()
      : null;
  const security = filters.security === "1";
  const status = filters.status?.trim().slice(0, 40) || null;
  const requestHeaders = await headers();
  const sessionRequest = new Request("https://smartlink.local/admin/security", {
    headers: new Headers(requestHeaders),
  });
  const sql = getDatabase();

  const [
    eventRows,
    blockedRows,
    allowedRows,
    quarantineRows,
    linkRows,
    mfa,
    sessions,
    deletionRows,
    auditRows,
    checkRows,
  ] = await Promise.all([
    sql`SELECT id,event_type,severity,created_at FROM smartlink_security_events ORDER BY created_at DESC LIMIT 50`,
    sql`SELECT id,domain,reason,created_at FROM smartlink_blocked_domains ORDER BY created_at DESC LIMIT 100`,
    sql`SELECT id,domain,note,created_at FROM smartlink_allowed_domains ORDER BY created_at DESC LIMIT 100`,
    sql`SELECT q.id,q.reason,q.status,q.created_at,q.detection_source,q.confidence,s.name,s.slug
        FROM smartlink_quarantine q JOIN smartlinks s ON s.id=q.smartlink_id
        WHERE q.status='pending' ORDER BY q.created_at DESC LIMIT 50`,
    sql`SELECT id,name,slug FROM smartlinks WHERE deleted_at IS NULL AND archived_at IS NULL
        ORDER BY created_at DESC LIMIT 300`,
    mfaStatus(admin.email),
    listAdminSessions(sessionRequest, admin.email),
    sql`SELECT id,contact_email,status,request_note,created_at,
          (visitor_cookie_hash IS NOT NULL) AS has_browser_cookie
        FROM smartlink_data_deletion_requests
        WHERE status IN ('pending','verified') ORDER BY created_at DESC LIMIT 100`,
    sql.query(
      `SELECT id,actor_email,action,target_smartlink_id,metadata,created_at
       FROM admin_audit_events
       WHERE ($1::text IS NULL OR action=$1)
         AND ($2::text IS NULL OR actor_email ILIKE '%'||$2||'%')
         AND ($3::uuid IS NULL OR target_smartlink_id=$3::uuid)
         AND ($4::timestamptz IS NULL OR created_at >= $4::timestamptz)
         AND ($5::timestamptz IS NULL OR created_at < $5::timestamptz + interval '1 day')
         AND ($6::boolean=false OR action IN (
           'domain_blocked','domain_unblocked','domain_allowed','domain_allow_removed',
           'security_check_run','quarantine_restored','quarantine_disabled','quarantine_deleted',
           'mfa_enabled','mfa_disabled','session_revoked','sessions_revoked',
           'login_success','login_failure','deletion_request_created','deletion_request_verified',
           'deletion_request_completed','deletion_request_rejected'
         ))
         AND ($7::text IS NULL OR metadata->>'status'=$7 OR metadata->>'classification'=$7)
       ORDER BY created_at DESC,id DESC LIMIT 100`,
      [action, administrator, link, from, to, security, status],
    ),
    sql`SELECT c.id,c.classification,c.provider,c.explanation,c.checked_at,s.name,s.slug
        FROM smartlink_security_checks c LEFT JOIN smartlinks s ON s.id=c.smartlink_id
        ORDER BY c.checked_at DESC LIMIT 50`,
  ]);

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Security Center</h1>
          <p className="small muted">
            Local destination policy, administrator security, privacy requests and audit
            search. <Link href="/admin/reports">Open abuse reports</Link>.
          </p>
        </div>
      </header>
      <SecurityCenter
        blockedDomains={
          blockedRows as Array<{
            id: number;
            domain: string;
            reason: string;
            created_at: Date;
          }>
        }
        allowedDomains={
          allowedRows as Array<{
            id: number;
            domain: string;
            note: string;
            created_at: Date;
          }>
        }
        links={linkRows as Array<{ id: string; name: string; slug: string }>}
        quarantine={
          quarantineRows as Array<{
            id: number;
            reason: string;
            status: string;
            created_at: Date;
            detection_source: string;
            confidence: number | null;
            name: string;
            slug: string;
            destination_url: string;
          }>
        }
        sessions={sessions}
        mfaEnabled={mfa.enabled}
        deletionRequests={
          deletionRows as Array<{
            id: string;
            contact_email: string | null;
            status: string;
            request_note: string;
            created_at: Date;
            has_browser_cookie: boolean;
          }>
        }
      />
      <section className="panel form-stack">
        <h2>Audit-log search</h2>
        <form className="filter-grid" method="get">
          <label>
            Action
            <input
              name="action"
              defaultValue={filters.action ?? ""}
              maxLength={80}
              placeholder="security_check_run"
            />
          </label>
          <label>
            Administrator
            <input
              name="administrator"
              defaultValue={filters.administrator ?? ""}
              maxLength={254}
              placeholder="owner@example.com"
            />
          </label>
          <label>
            Smartlink ID
            <input name="link" defaultValue={filters.link ?? ""} placeholder="UUID" />
          </label>
          <label>
            From date
            <input type="date" name="from" defaultValue={filters.from ?? ""} />
          </label>
          <label>
            To date
            <input type="date" name="to" defaultValue={filters.to ?? ""} />
          </label>
          <label>
            Status / classification
            <input
              name="status"
              defaultValue={filters.status ?? ""}
              maxLength={40}
              placeholder="blocked / unknown"
            />
          </label>
          <label className="checkbox">
            <input
              type="checkbox"
              name="security"
              value="1"
              defaultChecked={security}
            />{" "}
            Security events only
          </label>
          <div className="actions">
            <button className="button">Search audit log</button>
            <Link className="button secondary" href="/admin/security">
              Clear
            </Link>
          </div>
        </form>
        <p className="small muted">
          Showing up to 100 matching records. Audit entries expire under the existing
          90-day retention policy.
        </p>
        {rawLink && !link ? (
          <p className="error">
            The Smartlink ID filter was invalid; clear it and retry.
          </p>
        ) : null}
        {(auditRows as AuditRow[]).length === 0 ? (
          <p className="empty">No matching audit entries.</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Administrator</th>
                  <th>Action</th>
                  <th>Smartlink</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {(auditRows as AuditRow[]).map((row) => (
                  <tr key={row.id}>
                    <td>{dateTime(row.created_at)}</td>
                    <td>{row.actor_email}</td>
                    <td>{row.action}</td>
                    <td>{row.target_smartlink_id ?? "—"}</td>
                    <td>
                      <code>{JSON.stringify(row.metadata ?? {})}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="panel">
        <h2>Recent security events</h2>
        {(eventRows as SecurityEventRow[]).length === 0 ? (
          <p className="empty">No security events recorded.</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Severity</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {(eventRows as SecurityEventRow[]).map((event) => (
                  <tr key={event.id}>
                    <td>{event.event_type}</td>
                    <td>{event.severity}</td>
                    <td>{dateTime(event.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="panel">
        <h2>Destination safety-check history</h2>
        {(checkRows as SecurityCheckRow[]).length === 0 ? (
          <p className="empty">No destination checks have been recorded.</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Link</th>
                  <th>Classification</th>
                  <th>Provider</th>
                  <th>Explanation</th>
                </tr>
              </thead>
              <tbody>
                {(checkRows as SecurityCheckRow[]).map((check) => (
                  <tr key={check.id}>
                    <td>{dateTime(check.checked_at)}</td>
                    <td>
                      {check.name ?? "Deleted link"}{" "}
                      {check.slug ? `· ${check.slug}` : ""}
                    </td>
                    <td>{check.classification}</td>
                    <td>{check.provider}</td>
                    <td>{check.explanation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
