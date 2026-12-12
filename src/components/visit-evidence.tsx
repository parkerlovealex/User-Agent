import {
  fieldGroups,
  fieldNames,
  resolution,
  type FieldName,
} from "@/lib/device-fields";
import { display } from "@/lib/display";
import type { DeviceRecord } from "@/lib/admin-data";
import { CopyValue } from "./actions";
function Row({
  label,
  value,
  source,
  status,
  confidence,
}: {
  label: string;
  value: unknown;
  source: string;
  status: string;
  confidence?: string | null;
}) {
  const text = display(value);
  return (
    <div className="detail-row">
      <dt>{label}</dt>
      <dd>
        <div className="detail-value">
          <span>{text}</span>
          {text !== "Not Available" && (
            <CopyValue
              value={typeof value === "boolean" ? String(value) : text}
              iconOnly
              label={`Copy ${label}`}
            />
          )}
        </div>
        <small>
          {status} · {source}
          {confidence ? ` · ${confidence} confidence` : ""}
        </small>
      </dd>
    </div>
  );
}

export function VisitEvidence({ record: r }: { record: DeviceRecord }) {
  function captured(key: string, label: string, value: unknown) {
    return (
      <Row
        key={key}
        label={label}
        value={value}
        source={r.detection_sources[key] ?? "Unavailable"}
        status={r.availability[key] ?? "Not Available"}
        confidence={r.detection_confidence[key]}
      />
    );
  }

  return (
    <>
      <section className="panel wide">
        <h2>Visit trust</h2>
        {r.trust_score === null ? (
          <p>This visit has no recorded trust assessment.</p>
        ) : (
          <>
            <p>
              <strong>
                {r.trust_score}/100 · {r.risk_level} risk
              </strong>
            </p>
            <p>{r.risk_explanation}</p>
            <p className="small muted">
              This score describes consistency among reported signals. It cannot
              establish fraud.
            </p>
            {(
              [
                ["Positive signals", r.positive_reasons],
                ["Negative signals", r.negative_reasons],
              ] as const
            ).map(([l, reasons]) => (
              <div key={l}>
                <h3>{l}</h3>
                {reasons.length ? (
                  <ul>
                    {reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                ) : (
                  <p>None recorded.</p>
                )}
              </div>
            ))}
          </>
        )}
      </section>
      <section className="panel">
        <h2>Language, time zone and graphics</h2>
        <dl>
          {Object.entries({
            Language: r.raw_payload?.language,
            "Time zone": r.raw_payload?.timezone,
            "UTC offset (minutes west)": r.raw_payload?.timezoneOffset,
            "WebGL renderer": r.raw_payload?.webgl,
            WebDriver: r.raw_payload?.webdriver,
            "Browser APIs": r.raw_payload?.apis,
            "IP address": r.ip_address,
          }).map(([key, v]) => (
            <div className="detail-row" key={key}>
              <dt>{key}</dt>
              <dd>{display(v)}</dd>
            </div>
          ))}
        </dl>
      </section>
      {Object.entries(fieldGroups).map(([title, labels]) => (
        <section className="panel" key={title}>
          <h2>{title}</h2>
          <dl>
            {Object.entries(labels).map(([key, label]) =>
              captured(key, label, r[key as FieldName]),
            )}
            {title === "Screen Information" &&
              [
                [
                  "Screen resolution",
                  r.screen_width,
                  r.screen_height,
                  "screen.width + screen.height",
                ],
                [
                  "Viewport resolution",
                  r.viewport_width,
                  r.viewport_height,
                  "window.innerWidth + window.innerHeight",
                ],
              ].map(([label, w, h, source]) => {
                const value = resolution(w, h);
                return (
                  <Row
                    key={String(label)}
                    label={String(label) + " (CSS px)"}
                    value={value}
                    source={value ? String(source) : "Unavailable"}
                    status={value ? "Available" : "Not Available"}
                    confidence={value ? "High" : null}
                  />
                );
              })}
          </dl>
        </section>
      ))}
      <section className="panel">
        <h2>Client Hints</h2>
        <dl>
          {Object.entries(r.client_hints).map(([key, value]) =>
            captured(`client_hints.${key}`, key, value),
          )}
        </dl>
      </section>
      <section className="panel wide">
        <h2>Detection Sources and Confidence</h2>
        <p className="small muted">
          High identifies a directly reported value or explicit signature. Medium
          identifies an estimate, reduced value, or inferred classification.
        </p>
        <details>
          <summary>View field evidence</summary>
          <dl>
            {[
              ...fieldNames,
              ...Object.keys(r.client_hints).map((k) => `client_hints.${k}`),
            ].map((k) => (
              <Row
                key={k}
                label={k}
                value={r.detection_sources[k]}
                status={r.availability[k]}
                source="Detection evidence"
                confidence={r.detection_confidence[k]}
              />
            ))}
          </dl>
        </details>
      </section>

      <section className="panel wide">
        <h2>Visit data</h2>
        <details>
          <summary>Raw validated JSON</summary>
          <pre className="visit-json">{JSON.stringify(r.raw_payload, null, 2)}</pre>
        </details>
        <details>
          <summary>Normalized fingerprint signals</summary>
          <pre className="visit-json">
            {JSON.stringify(r.normalized_signals, null, 2)}
          </pre>
        </details>
      </section>
    </>
  );
}
