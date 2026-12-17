import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/require-admin";
import { getDeviceCatalog, validCatalogModelCode } from "@/lib/device-catalog";
import {
  catalogDataFields,
  catalogProofFields,
  catalogSections,
} from "@/lib/device-catalog-fields";

export const metadata = { title: "Device catalog record" };

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "Not available";
  }
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.length
      ? value.map(displayValue).join(", ")
      : "Not available";
  }
  if (typeof value === "object") {
    const item = value as Record<string, unknown>;
    if (typeof item.width === "number" && typeof item.height === "number") {
      const estimate = item.estimate === true ? " (estimated physical)" : "";
      return `${item.width} × ${item.height} px${estimate}`;
    }
    return JSON.stringify(value);
  }
  return String(value);
}

function isoDate(value: string | Date) {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function safeSourceUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function downloadHref(
  format: "json" | "csv",
  section: string,
  modelCode: string,
) {
  const query = new URLSearchParams({ format, section, modelCode });
  return `/api/admin/catalog/export?${query.toString()}`;
}

export default async function DeviceCatalogRecord({
  params,
}: {
  params: Promise<{ modelCode: string }>;
}) {
  await requireAdmin();
  const { modelCode: rawModelCode } = await params;
  let modelCode: string;
  try {
    modelCode = decodeURIComponent(rawModelCode).toUpperCase();
  } catch {
    notFound();
  }
  if (!validCatalogModelCode(modelCode)) notFound();
  const record = await getDeviceCatalog(modelCode);
  if (!record) notFound();

  const evidence = record.field_evidence ?? {};
  const grades = record.evidence_grade_per_field ?? {};
  const exportLinks = (section: string) => (
    <span className="actions">
      <a href={downloadHref("json", section, modelCode)}>JSON</a>
      <a href={downloadHref("csv", section, modelCode)}>CSV</a>
    </span>
  );

  return (
    <>
      <Link className="back-link" href="/admin/catalog">
        Back to device catalog
      </Link>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Model-code catalog record</p>
          <h1>{record.model_code}</h1>
          <p className="small muted">
            {record.brand ?? "Brand unknown"} ·{" "}
            {Number(record.completeness_score).toFixed(2)}% complete ·{" "}
            {record.missing_fields.length} missing fields
          </p>
        </div>
        <div className="actions">
          <a
            className="button compact"
            href={downloadHref("json", "all", modelCode)}
          >
            Export JSON
          </a>
          <a
            className="button compact secondary"
            href={downloadHref("csv", "all", modelCode)}
          >
            Export CSV
          </a>
        </div>
      </header>

      <section className="panel">
        <h2>Catalog status</h2>
        <dl>
          <div className="detail-row">
            <dt>Lookup queue</dt>
            <dd>{record.lookup_status}</dd>
          </div>
          <div className="detail-row">
            <dt>Observation count</dt>
            <dd>{record.observation_count}</dd>
          </div>
          <div className="detail-row">
            <dt>First observed</dt>
            <dd>{isoDate(record.first_seen_at)}</dd>
          </div>
          <div className="detail-row">
            <dt>Last observed</dt>
            <dd>{isoDate(record.last_seen_at)}</dd>
          </div>
          <div className="detail-row">
            <dt>Capture sessions</dt>
            <dd>
              {record.active_capture_sessions} retained ·{" "}
              {record.strict_bound_sessions} with same-device fingerprint binding
            </dd>
          </div>
          <div className="detail-row">
            <dt>Missing fields</dt>
            <dd>
              {record.missing_fields.length
                ? record.missing_fields.join(", ")
                : "None"}
            </dd>
          </div>
          <div className="detail-row">
            <dt>Model suffix</dt>
            <dd>
              {record.model_suffix ?? "Not observed"} — a suffix is not treated
              as a verified sales region.
            </dd>
          </div>
          <div className="detail-row">
            <dt>Derived patch month</dt>
            <dd>{record.security_patch_month ?? "Not available"}</dd>
          </div>
        </dl>
      </section>

      {catalogSections.map((section) => (
        <section className="panel" key={section.key}>
          <div className="list-heading">
            <h2>{section.title}</h2>
            {exportLinks(section.key)}
          </div>
          <dl>
            {section.fields.map(([key, label]) => {
              const item = evidence[key];
              const grade = grades[key] ?? item?.grade ?? "empty";
              return (
                <div className="detail-row" key={key}>
                  <dt>
                    {label}
                    <small className="muted"> · {grade}</small>
                  </dt>
                  <dd>
                    {displayValue(record[key])}
                    {item?.source_date ? (
                      <small className="muted">
                        Observed / sourced: {item.source_date}
                      </small>
                    ) : null}
                    {safeSourceUrl(item?.source_url) ? (
                      <small>
                        <a
                          href={safeSourceUrl(item?.source_url)!}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Evidence source
                        </a>
                      </small>
                    ) : (
                      <small className="muted">
                        External source URL: not supplied
                      </small>
                    )}
                    {item?.note ? (
                      <small className="muted">{item.note}</small>
                    ) : null}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      ))}

      <section className="panel">
        <div className="list-heading">
          <h2>Proof fields</h2>
          {exportLinks("proof")}
        </div>
        <p className="small muted">
          Each data field carries its own source URL, source date, evidence grade
          and note. Visitor-derived values have no external source URL and are
          labeled accordingly.
        </p>
        <div
          className="table-scroll"
          role="region"
          aria-label="Per-field evidence"
          tabIndex={0}
        >
          <table>
            <thead>
              <tr>
                <th>Field</th>
                <th>Evidence grade</th>
                <th>Source date</th>
                <th>Source URL</th>
              </tr>
            </thead>
            <tbody>
              {catalogDataFields.map((key) => {
                const item = evidence[key];
                return (
                  <tr key={key}>
                    <td>{key}</td>
                    <td>{grades[key] ?? item?.grade ?? "empty"}</td>
                    <td>{item?.source_date ?? "—"}</td>
                    <td>
                      {safeSourceUrl(item?.source_url) ? (
                        <a
                          href={safeSourceUrl(item?.source_url)!}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open source
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <dl>
          <div className="detail-row">
            <dt>{catalogProofFields[2][1]}</dt>
            <dd>
              {record.strict_bound_sessions > 0
                ? "Strict same-device binding is present: retained click ID links to the visit's Fingerprint v1 evidence."
                : "Strict binding policy is configured, but no qualifying retained Fingerprint v1 capture is currently available."}
              <small className="muted">
                {record.strict_bound_sessions} active retained bindings. Bindings
                are deleted when their source click expires or is deleted.
              </small>
            </dd>
          </div>
        </dl>
      </section>
    </>
  );
}
