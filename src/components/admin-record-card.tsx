import type { AdminRecord } from "@/lib/admin-data";
import { AdminRecordActions } from "./admin-record-actions";
import styles from "./admin.module.css";

type AdminRecordCardProps = { record: AdminRecord };

function displayValue(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined || value === "") return "Not available";
  return String(value);
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles["detail-item"]}>
      <span className={styles["detail-label"]}>{label}</span>
      <span className={styles["detail-value"]}>{value}</span>
    </div>
  );
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

function formatJson(value: unknown): string {
  return value ? (JSON.stringify(value, null, 2) ?? "Not available") : "Not available";
}

export function AdminRecordCard({ record }: AdminRecordCardProps) {
  const place = [record.city, record.region, record.country].filter(Boolean).join(", ");
  const browser = [record.browserName, record.browserVersion].filter(Boolean).join(" ");
  const device = [record.deviceVendor, record.deviceModel, record.deviceType]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className={styles["record-card"]}>
      <div className={styles["record-summary"]}>
        <h2 className={styles["record-ip"]}>{displayValue(record.ipAddress)}</h2>
        <div className={styles["record-meta"]}>
          <span>{displayValue(browser)}</span>
          <span>{displayValue(place)}</span>
          <span>{record.trafficClass.replaceAll("_", " ")}</span>
          <span>Last seen {formatDate(record.lastSeen)}</span>
        </div>
      </div>
      <details className={styles["record-details"]}>
        <summary>View full record · {record.pageViewCount} page views</summary>
        <div className={styles["detail-grid"]}>
          <DetailItem label="Session ID" value={record.id} />
          <DetailItem label="Consent version" value={record.consentVersion} />
          <DetailItem label="Consent accepted" value={formatDate(record.consentedAt)} />
          <DetailItem label="First seen" value={formatDate(record.firstSeen)} />
          <DetailItem label="Last seen" value={formatDate(record.lastSeen)} />
          <DetailItem label="Last updated" value={formatDate(record.updatedAt)} />
          <DetailItem label="Retention expiry" value={formatDate(record.expiresAt)} />
          <DetailItem label="Browser" value={displayValue(browser)} />
          <DetailItem
            label="Operating system"
            value={
              [record.osName, record.osVersion].filter(Boolean).join(" ") ||
              "Not available"
            }
          />
          <DetailItem label="Device" value={displayValue(device)} />
          <DetailItem
            label="In-app browser"
            value={displayValue(record.inAppBrowser)}
          />
          <DetailItem label="Location" value={displayValue(place)} />
          <DetailItem
            label="Coordinates"
            value={
              record.latitude === null || record.longitude === null
                ? "Not available"
                : `${record.latitude}, ${record.longitude}`
            }
          />
          <DetailItem label="ISP" value={displayValue(record.isp)} />
          <DetailItem label="Organization" value={displayValue(record.organization)} />
          <DetailItem label="ASN" value={displayValue(record.asn)} />
          <DetailItem
            label="Network domain"
            value={displayValue(record.networkDomain)}
          />
          <DetailItem
            label="Proxy / VPN / Tor / Hosting"
            value={[record.proxy, record.vpn, record.tor, record.hosting]
              .map(displayValue)
              .join(" / ")}
          />
          <DetailItem label="Provider status" value={record.networkProviderStatus} />
          <DetailItem
            label="Traffic classification"
            value={`${record.trafficClass} (${record.trafficConfidence}%)`}
          />
          <DetailItem
            label="Traffic reason"
            value={displayValue(record.trafficReason)}
          />
          <DetailItem label="Language" value={displayValue(record.language)} />
          <DetailItem label="Timezone" value={displayValue(record.timezone)} />
          <DetailItem
            label="Screen size"
            value={
              record.screenWidth && record.screenHeight
                ? `${record.screenWidth} × ${record.screenHeight}`
                : "Not available"
            }
          />
          <DetailItem
            label="Detection confidence"
            value={formatJson(record.detectionConfidence)}
          />
          <DetailItem label="Client Hints" value={formatJson(record.clientHints)} />
          <DetailItem label="Full User-Agent" value={record.userAgent} />
        </div>
        <section className={styles["page-history"]}>
          <h3 className={styles["panel-title"]}>Page-view history</h3>
          {record.pageViews.length ? (
            <ul className={styles["history-list"]}>
              {record.pageViews.map((view, index) => (
                <li key={`${view.viewedAt}-${view.path}-${index}`}>
                  <strong>{view.path}</strong>
                  <span>
                    {formatDate(view.viewedAt)} · {view.trafficClass}
                  </span>
                  {view.referrer ? <span>Referrer: {view.referrer}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles["admin-description"]}>
              No page-view history is available.
            </p>
          )}
        </section>
      </details>
      <AdminRecordActions recordId={record.id} />
    </article>
  );
}
