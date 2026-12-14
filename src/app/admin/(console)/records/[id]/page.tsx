import { notFound } from "next/navigation";
import Link from "next/link";
import { requireAdmin } from "@/lib/require-admin";
import { singleRecord } from "@/lib/admin-data";
import { dateTime } from "@/lib/display";
import { isUuid } from "@/lib/validation";
import { CopyValue, DeleteButton } from "@/components/actions";
import { VisitEvidence } from "@/components/visit-evidence";
export const metadata = { title: "Visit detail" };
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
              "Consent status": r.consent_status,
              "Consent time": r.consented_at ? dateTime(r.consented_at) : "—",
              "Notice revision": r.notice_revision,
              "Accepted notice": r.consent_notice,
              Expires: dateTime(r.expires_at),
            })
              .filter(([, value]) => value != null)
              .map(([label, value]) => (
                <div key={label} className="detail-row">
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            {r.fingerprint_hash && (
              <div className="detail-row">
                <dt>Device fingerprint ({r.fingerprint_version})</dt>
                <dd>
                  <Link href={`/admin/devices/${r.fingerprint_hash}`}>
                    {r.fingerprint_hash}
                  </Link>
                  <CopyValue
                    value={r.fingerprint_hash}
                    label="Copy fingerprint"
                    iconOnly
                  />
                  {r.duplicate_device ? "Returning device" : "First observed"}
                </dd>
              </div>
            )}
          </dl>
        </section>
        {r.consent_status === "accepted" ? (
          <VisitEvidence record={r} />
        ) : (
          <section className="panel">
            <h2>Declined visit</h2>
            <p>The visitor continued without sharing device information.</p>
          </section>
        )}
      </div>
    </>
  );
}
