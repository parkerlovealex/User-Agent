import { notFound } from "next/navigation";
import Link from "next/link";
import { requireAdmin } from "@/lib/require-admin";
import { singleRecord } from "@/lib/admin-data";
import { dateTime } from "@/lib/display";
import { isUuid } from "@/lib/validation";
import { CopyValue, DeleteButton } from "@/components/actions";
import { VisitEvidence } from "@/components/visit-evidence";
export const metadata = { title: "Visit detail" };

function detailValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value) ?? "Unavailable";
}
export default async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const r = await singleRecord(id);
  if (!r) notFound();
  return (
    <>
      <Link className="back-link" href="/admin/records">
        Back to visits
      </Link>
      <header className="page-heading">
        <div>
          <p className="eyebrow">{r.smartlink_name}</p>
          <h1>Visit detail</h1>
          <code>{r.id}</code>
        </div>
        <div className="actions">
          <CopyValue value={JSON.stringify(r, null, 2)} label="Copy complete record" />
          <DeleteButton
            path={`/api/admin/records/${id}`}
            returnTo="/admin/records"
            message="Permanently delete this visit?"
          />
        </div>
      </header>
      <div className="detail-grid">
        <section className="panel wide">
          <h2>Collection Timestamp</h2>
          <dl>
            {Object.entries({
              Smartlink: r.smartlink_name,
              "Link source":
                r.smartlink_source === "public_shortener"
                  ? "Public shortener"
                  : "Admin-created",
              "Visit reference": r.click_reference,
              "Collected at": r.collected_at ? dateTime(r.collected_at) : null,
              "Visit time": dateTime(r.clicked_at),
              "Visit type":
                r.consent_status === "accepted"
                  ? "Full browser"
                  : r.consent_status === "declined"
                    ? "Cancelled"
                    : "Server-only",
              "Collection start time": r.consented_at ? dateTime(r.consented_at) : null,
              "Notice revision": r.notice_revision,
              "Collection mode":
                r.consent_status === "server_only"
                  ? "Server-only request record"
                  : r.consent_status === "accepted"
                    ? "Full browser collection"
                    : "Cancelled before sharing",
              "Visitor cookie grouping": r.visitor_cookie_grouped
                ? "First-party cookie hash available"
                : "Not available",
              "Request metadata": r.request_metadata,
              "Opening notice": r.consent_notice,
              Expires: dateTime(r.expires_at),
            })
              .filter(([, value]) => value != null)
              .map(([label, value]) => (
                <div key={label} className="detail-row">
                  <dt>{label}</dt>
                  <dd>{detailValue(value)}</dd>
                </div>
              ))}
            {r.device_group_id && (
              <div className="detail-row">
                <dt>
                  {r.visitor_cookie_grouped
                    ? "Visitor cookie group"
                    : `Device fingerprint (${r.fingerprint_version})`}
                </dt>
                <dd>
                  <a href={`/admin/devices/${r.device_group_id}`}>
                    {r.device_group_id}
                  </a>
                  <CopyValue
                    value={r.device_group_id}
                    label="Copy visitor / device group key"
                    iconOnly
                  />
                  {r.duplicate_device ? "Returning device" : "Group observed"}
                </dd>
              </div>
            )}
          </dl>
        </section>
        {r.consent_status === "accepted" || r.consent_status === "server_only" ? (
          <>
            <VisitEvidence record={r} />
          </>
        ) : (
          <section className="panel">
            <h2>Cancelled visit</h2>
            <p>
              The visitor cancelled before the countdown completed. Only the minimal
              link, time and cancellation count were stored.
            </p>
          </section>
        )}
      </div>
    </>
  );
}
