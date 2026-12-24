import { Fingerprint, Network, ShieldCheck } from "lucide-react";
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

function SimpleRow({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="detail-row">
      <dt>{label}</dt>
      <dd>{display(value)}</dd>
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

  const advanced = r.advanced_signals ?? {};
  const vercel = r.vercel_metadata ?? {};
  const v2State =
    r.consent_status === "server_only"
      ? "Not collected (no client payload)"
      : r.fingerprint_v2_version === null
        ? "Not evaluated (historical visit)"
        : r.fingerprint_v2_available
          ? "Available in shadow mode"
          : "Insufficient supported signals";
  const comparisonState =
    r.fingerprint_hash && r.fingerprint_v2_available
      ? r.duplicate_device === r.fingerprint_v2_duplicate_candidate
        ? "v1 and v2 candidate decisions agree"
        : "v1 and v2 candidate decisions differ"
      : "Not comparable for this visit";
  const v2CandidateStatus =
    r.consent_status === "server_only"
      ? "Not collected (no client payload)"
      : r.fingerprint_v2_version !== "v2"
        ? "Not evaluated"
        : !r.fingerprint_v2_available
          ? "Insufficient supported signals"
          : r.fingerprint_v2_duplicate_candidate
            ? `Candidate (${r.fingerprint_v2_match_count} prior matches)`
            : "No earlier candidate match";
  const v2Coverage =
    r.fingerprint_v2_signal_count >= 8
      ? "High signal coverage"
      : r.fingerprint_v2_signal_count >= 5
        ? "Medium signal coverage"
        : r.fingerprint_v2_signal_count > 0
          ? "Low signal coverage"
          : "No stable signals available";

  return (
    <>
      {r.consent_status === "server_only" && (
        <section className="panel wide">
          <h2>Server-only visit</h2>
          <p>
            No client observation payload was received (for example, JavaScript was
            disabled or collection timed out). This record contains request headers and
            server-parsed User-Agent evidence only. Browser-only observations, screen
            details and fingerprints were not collected.
          </p>
        </section>
      )}
      <section className="panel wide">
        <h2>
          <ShieldCheck size={20} /> Visit trust
        </h2>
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
              Scoring rules: {r.trust_score_version ?? "Legacy, unversioned"}. This
              probabilistic score describes consistency among reported observations; it
              is not a verified identity or fraud determination.
            </p>
            <p className="small muted">
              Evidence categories:{" "}
              {r.trust_evidence_categories.length
                ? r.trust_evidence_categories.join(", ")
                : "No categorized evidence"}
            </p>
            {(
              [
                ["Positive signals", r.positive_reasons],
                ["Negative signals", r.negative_reasons],
              ] as const
            ).map(([label, reasons]) => (
              <div key={label}>
                <h3>{label}</h3>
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

      <section className="panel wide">
        <h2>
          <Fingerprint size={20} /> Fingerprint comparison
        </h2>
        <dl>
          <SimpleRow
            label="Fingerprint v1 (production duplicate decision)"
            value={
              r.fingerprint_hash
                ? r.duplicate_device
                  ? "Returning v1 match"
                  : "No earlier v1 match"
                : "Unavailable"
            }
          />
          <SimpleRow label="Fingerprint v2 status" value={v2State} />
          <SimpleRow label="Fingerprint v2 candidate" value={v2CandidateStatus} />
          <SimpleRow
            label="Prior v2 candidate matches"
            value={r.fingerprint_v2_match_count}
          />
          <SimpleRow
            label="v2 signal-group coverage"
            value={`${v2Coverage} (${r.fingerprint_v2_signal_count}/9 groups)`}
          />
          <SimpleRow label="v1/v2 comparison" value={comparisonState} />
        </dl>
        <p className="small muted">
          Fingerprint v2 is comparison-only. It does not replace Fingerprint v1, change
          the production duplicate decision, or affect the trust score. A match is a
          candidate signal, not proof of a physical device.
        </p>
        <details>
          <summary>View normalized v2 allowlist</summary>
          <pre className="visit-json">
            {JSON.stringify(r.fingerprint_v2_signals, null, 2)}
          </pre>
        </details>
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
          }).map(([key, value]) => (
            <SimpleRow key={key} label={key} value={value} />
          ))}
        </dl>
      </section>

      <section className="panel">
        <h2>Browser runtime and locale</h2>
        <dl>
          {Object.entries({
            "Navigator vendor": advanced.vendor,
            "Preferred languages": advanced.languages,
            "Resolved locale": advanced.resolvedLocale,
            "Cookies enabled": advanced.cookieEnabled,
            "Browser online state": advanced.online,
            "Global Privacy Control": (
              advanced.privacy as Record<string, unknown> | undefined
            )?.globalPrivacyControl,
            "Do Not Track": (advanced.privacy as Record<string, unknown> | undefined)
              ?.doNotTrack,
            "PDF viewer enabled": advanced.pdfViewerEnabled,
            Plugins: advanced.plugins,
            "CPU bucket (1 slow, 5 fast)": advanced.cpuBucket,
            "WebRTC candidates": advanced.webrtc,
            "DNS servers": advanced.dns,
          }).map(([label, value]) => (
            <SimpleRow key={label} label={label} value={value} />
          ))}
        </dl>
      </section>

      <section className="panel">
        <h2>Display and input capabilities</h2>
        <dl>
          {Object.entries({
            "Orientation angle": advanced.orientationAngle,
            "Pixel depth": advanced.pixelDepth,
            "Visual viewport": advanced.visualViewport,
            "Display color gamut": advanced.displayGamut,
            "Dynamic range": advanced.dynamicRange,
            "Pointer capability": advanced.pointer,
          }).map(([label, value]) => (
            <SimpleRow key={label} label={label} value={value} />
          ))}
        </dl>
      </section>

      <section className="panel">
        <h2>WebGL and WebGPU</h2>
        <dl>
          {Object.entries({
            "WebGL summary": advanced.webgl,
            "WebGPU summary": advanced.webgpu,
          }).map(([label, value]) => (
            <SimpleRow key={label} label={label} value={value} />
          ))}
        </dl>
      </section>

      <section className="panel">
        <h2>Network and storage capabilities</h2>
        <dl>
          {Object.entries({
            "Coarse network hints": advanced.network,
            "Storage capabilities": advanced.storage,
          }).map(([label, value]) => (
            <SimpleRow key={label} label={label} value={value} />
          ))}
        </dl>
      </section>

      <section className="panel wide">
        <h2>Server request metadata</h2>
        <dl>
          {Object.entries({
            Referrer: r.request_metadata?.referrer,
            "Accept-Language": r.request_metadata?.acceptLanguage,
            "X-Requested-With (in-app package)": r.request_metadata?.requestedWith,
            Accept: r.request_metadata?.accept,
            "Accept-Encoding": r.request_metadata?.acceptEncoding,
            "Sec-Fetch-Dest": r.request_metadata?.secFetchDest,
            "Sec-Fetch-Mode": r.request_metadata?.secFetchMode,
            "Sec-Fetch-Site": r.request_metadata?.secFetchSite,
            "Upgrade-Insecure-Requests": r.request_metadata?.upgradeInsecureRequests,
            "Client Hints request headers": r.request_metadata?.clientHintHeaders,
            "First-party visitor grouping": r.visitor_cookie_grouped
              ? "HMACed visitor cookie available"
              : "Not available",
          }).map(([label, value]) => (
            <SimpleRow key={label} label={label} value={value} />
          ))}
        </dl>
      </section>

      <section className="panel">
        <h2>
          <Network size={20} /> Vercel request metadata
        </h2>
        <dl>
          {Object.entries({
            "JA3 digest": vercel.ja3Digest,
            "JA4 digest": vercel.ja4Digest,
            "IP country": vercel.ipCountry,
            "IP region": vercel.ipRegion,
            "IP time zone": vercel.ipTimezone,
          }).map(([label, value]) => (
            <SimpleRow key={label} label={label} value={value} />
          ))}
        </dl>
        <p className="small muted">
          Only Vercel-provided request headers are used. No third-party IP enrichment,
          ASN/ISP classification, precise coordinates or postal data are requested.
          Missing platform headers remain unavailable.
        </p>
        <p className="small muted">
          BotID is not installed. This release does not include a separately verified
          post-countdown integration, so no BotID client code is injected.
        </p>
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
              ].map(([label, width, height, source]) => {
                const value = resolution(width, height);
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
              ...Object.keys(r.client_hints).map((key) => `client_hints.${key}`),
            ].map((key) => (
              <Row
                key={key}
                label={key}
                value={r.detection_sources[key]}
                status={r.availability[key]}
                source="Detection evidence"
                confidence={r.detection_confidence[key]}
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
          <summary>Normalized v1 fingerprint signals</summary>
          <pre className="visit-json">
            {JSON.stringify(r.normalized_signals, null, 2)}
          </pre>
        </details>
      </section>
    </>
  );
}
