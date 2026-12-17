import Link from "next/link";
import { requireAdmin } from "@/lib/require-admin";
import { getDatabase } from "@/lib/database";
import { dateTime } from "@/lib/display";

export const metadata = { title: "Device research and signal review" };
export const dynamic = "force-dynamic";

type QueueStats = { status: string; count: number };
type SourceRow = {
  source_key: string;
  display_name: string;
  hostname: string;
  enabled: boolean;
  requests_today: number;
  daily_budget: number;
  requests_this_hour: number;
  hourly_budget: number;
  min_interval_seconds: number;
  last_request_at: Date | string | null;
  last_success_at: Date | string | null;
  techapi_cache_collections: number;
  techapi_fresh_cache_collections: number;
  robots_allowed: boolean | null;
  robots_checked_at: Date | string | null;
  source_status: string;
  last_error: string | null;
};
type CandidateRow = {
  id: number;
  model_code: string;
  source_url: string;
  source_title: string;
  source_date: Date | string | null;
  source_license: string | null;
  grade: string;
  field_name: string;
  candidate_value: unknown;
  extraction_note: string;
};
type MatchRow = {
  id: number;
  model_code: string;
  observation_count: number;
  comparisons: Record<string, unknown>;
  confidence: number;
  status: string;
  compatible_count: number;
  ambiguous_count: number;
  conflict_count: number;
  last_seen_at: Date | string;
};

type QueueRow = {
  model_code: string;
  status: string;
  attempt_count: number;
  next_attempt_at: Date | string | null;
  last_attempt_at: Date | string | null;
  last_error: string | null;
  last_result_note: string | null;
  missing_count: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseRows<T>(value: unknown, parse: (row: Record<string, unknown>) => T): T[] {
  if (!Array.isArray(value)) {
    throw new Error("The database returned an invalid row collection.");
  }
  return value.map((entry) => {
    if (!isRecord(entry)) {
      throw new Error("The database returned an invalid row.");
    }
    return parse(entry);
  });
}

function stringField(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (typeof value !== "string") {
    throw new Error(`The database row is missing ${key}.`);
  }
  return value;
}

function nullableStringField(row: Record<string, unknown>, key: string): string | null {
  const value = row[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new Error(`The database row has an invalid ${key}.`);
  }
  return value;
}

function numberField(row: Record<string, unknown>, key: string): number {
  const value = row[key];
  const parsed =
    typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(parsed)) {
    throw new Error(`The database row has an invalid ${key}.`);
  }
  return parsed;
}

function nullableDateField(
  row: Record<string, unknown>,
  key: string,
): Date | string | null {
  const value = row[key];
  if (value === null || value === undefined) return null;
  if (value instanceof Date || typeof value === "string") return value;
  throw new Error(`The database row has an invalid ${key}.`);
}

function dateField(row: Record<string, unknown>, key: string): Date | string {
  const value = nullableDateField(row, key);
  if (value === null) {
    throw new Error(`The database row is missing ${key}.`);
  }
  return value;
}

function booleanField(row: Record<string, unknown>, key: string): boolean {
  const value = row[key];
  if (typeof value !== "boolean") {
    throw new Error(`The database row has an invalid ${key}.`);
  }
  return value;
}

function nullableBooleanField(
  row: Record<string, unknown>,
  key: string,
): boolean | null {
  const value = row[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "boolean") {
    throw new Error(`The database row has an invalid ${key}.`);
  }
  return value;
}

function objectField(
  row: Record<string, unknown>,
  key: string,
): Record<string, unknown> {
  const value = row[key];
  if (!isRecord(value)) throw new Error(`The database row has an invalid ${key}.`);
  return value;
}

function nullableValueField(row: Record<string, unknown>, key: string): unknown {
  return row[key] ?? null;
}

function recordHref(modelCode: string): string {
  return `/admin/catalog/${encodeURIComponent(modelCode)}`;
}

function showValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "Not available";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

function sourceDate(value: Date | string | null) {
  if (!value) return "Date not supplied by source";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date not supplied by source"
    : date.toISOString();
}

export default async function DeviceResearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    ran?: string;
    research?: string;
    matches?: string;
    reviewed?: string;
    signal?: string;
    source?: string;
  }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const sql = getDatabase();
  const [
    queueStatsResult,
    sourcesResult,
    candidatesResult,
    matchesResult,
    queueRowsResult,
  ] = await Promise.all([
    sql.query(
      `SELECT status,count(*)::int AS count
       FROM device_catalog_missing_queue GROUP BY status ORDER BY status`,
    ),
    sql.query(
      `SELECT source_key,display_name,hostname,enabled,requests_today,daily_budget,
              requests_this_hour,hourly_budget,min_interval_seconds,last_request_at,last_success_at,
              CASE WHEN source_key='techapi' THEN
                (SELECT count(*)::int FROM techapi_collection_cache)
                ELSE 0 END AS techapi_cache_collections,
              CASE WHEN source_key='techapi' THEN
                (SELECT count(*)::int FROM techapi_collection_cache WHERE expires_at>now())
                ELSE 0 END AS techapi_fresh_cache_collections,
              robots_allowed,robots_checked_at,source_status,last_error
       FROM device_research_sources ORDER BY display_name`,
    ),
    sql.query(
      `SELECT c.id,c.model_code,c.source_url,c.source_title,c.source_date,c.source_license,
              f.field_name,f.candidate_value,f.grade,f.extraction_note
       FROM device_research_candidates c
       JOIN device_research_candidate_fields f ON f.candidate_id=c.id
       WHERE f.review_status='pending'
       ORDER BY c.created_at DESC,c.id DESC,f.field_name
       LIMIT 100`,
    ),
    sql.query(
      `SELECT id,model_code,observation_count,comparisons,confidence,status,
              compatible_count,ambiguous_count,conflict_count,last_seen_at
       FROM device_catalog_signal_matches
       WHERE status IN ('needs_review','corroborated','insufficient')
         AND expires_at>now()
       ORDER BY CASE status WHEN 'needs_review' THEN 0 WHEN 'corroborated' THEN 1 ELSE 2 END,
                updated_at DESC
       LIMIT 100`,
    ),
    sql.query(
      `SELECT model_code,status,attempt_count,next_attempt_at,last_attempt_at,last_error,last_result_note,
              cardinality(missing_fields)::int AS missing_count
       FROM device_catalog_missing_queue
       ORDER BY CASE status WHEN 'retrying' THEN 0 WHEN 'pending' THEN 1 WHEN 'running' THEN 2 ELSE 3 END,
                next_attempt_at
       LIMIT 50`,
    ),
  ]);

  const queueStats = parseRows(queueStatsResult, (row): QueueStats => ({
    status: stringField(row, "status"),
    count: numberField(row, "count"),
  }));
  const sources = parseRows(sourcesResult, (row): SourceRow => ({
    source_key: stringField(row, "source_key"),
    display_name: stringField(row, "display_name"),
    hostname: stringField(row, "hostname"),
    enabled: booleanField(row, "enabled"),
    requests_today: numberField(row, "requests_today"),
    daily_budget: numberField(row, "daily_budget"),
    requests_this_hour: numberField(row, "requests_this_hour"),
    hourly_budget: numberField(row, "hourly_budget"),
    min_interval_seconds: numberField(row, "min_interval_seconds"),
    last_request_at: nullableDateField(row, "last_request_at"),
    last_success_at: nullableDateField(row, "last_success_at"),
    techapi_cache_collections: numberField(row, "techapi_cache_collections"),
    techapi_fresh_cache_collections: numberField(
      row,
      "techapi_fresh_cache_collections",
    ),
    robots_allowed: nullableBooleanField(row, "robots_allowed"),
    robots_checked_at: nullableDateField(row, "robots_checked_at"),
    source_status: stringField(row, "source_status"),
    last_error: nullableStringField(row, "last_error"),
  }));
  const candidates = parseRows(candidatesResult, (row): CandidateRow => ({
    id: numberField(row, "id"),
    model_code: stringField(row, "model_code"),
    source_url: stringField(row, "source_url"),
    source_title: stringField(row, "source_title"),
    source_date: nullableDateField(row, "source_date"),
    source_license: nullableStringField(row, "source_license"),
    grade: stringField(row, "grade"),
    field_name: stringField(row, "field_name"),
    candidate_value: nullableValueField(row, "candidate_value"),
    extraction_note: stringField(row, "extraction_note"),
  }));
  const matches = parseRows(matchesResult, (row): MatchRow => ({
    id: numberField(row, "id"),
    model_code: stringField(row, "model_code"),
    observation_count: numberField(row, "observation_count"),
    comparisons: objectField(row, "comparisons"),
    confidence: numberField(row, "confidence"),
    status: stringField(row, "status"),
    compatible_count: numberField(row, "compatible_count"),
    ambiguous_count: numberField(row, "ambiguous_count"),
    conflict_count: numberField(row, "conflict_count"),
    last_seen_at: dateField(row, "last_seen_at"),
  }));
  const queueRows = parseRows(queueRowsResult, (row): QueueRow => ({
    model_code: stringField(row, "model_code"),
    status: stringField(row, "status"),
    attempt_count: numberField(row, "attempt_count"),
    next_attempt_at: nullableDateField(row, "next_attempt_at"),
    last_attempt_at: nullableDateField(row, "last_attempt_at"),
    last_error: nullableStringField(row, "last_error"),
    last_result_note: nullableStringField(row, "last_result_note"),
    missing_count: numberField(row, "missing_count"),
  }));

  const queueCount = (status: string) =>
    queueStats.find((item) => item.status === status)?.count ?? 0;

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Device catalog operations</p>
          <h1>Research &amp; signal review</h1>
          <p className="small muted">
            Slow public-source research queue, field-level evidence review, and
            consistency checks. No research result is promoted automatically. Current
            Wikimedia API paths are robots-blocked.
          </p>
        </div>
        <div className="actions">
          <Link className="button compact secondary" href="/admin/catalog">
            Back to catalog
          </Link>
          <form action="/api/admin/catalog/research/run" method="post">
            <button className="button compact">Run one slow batch</button>
          </form>
        </div>
      </header>

      {params.ran === "1" && (
        <p className="notice success" role="status">
          Batch finished: {params.research ?? "0"} research item(s),{" "}
          {params.matches ?? "0"} signal review record(s).
        </p>
      )}
      {params.reviewed === "1" && (
        <p className="notice success" role="status">
          Candidate field review saved.
        </p>
      )}
      {params.signal === "reviewed" && (
        <p className="notice success" role="status">
          Signal review saved.
        </p>
      )}
      {params.source === "updated" && (
        <p className="notice success" role="status">
          Source setting updated.
        </p>
      )}

      <section className="panel">
        <h2>Background queue</h2>
        <p className="small muted">
          The scheduled worker handles at most three model codes per run, serially,
          within a 42-second time budget. Each host has its own minimum interval and
          daily request budget; robots.txt is checked before every source path.
          Wikipedia remains configured but is paused when its REST paths are disallowed.
          Positive cache: 30 days; empty lookup cache: 7 days.
        </p>
        <div className="metric-grid dashboard-platform-metrics">
          {["pending", "queued", "running", "retrying", "completed", "blocked"].map(
            (status) => (
              <article className="metric" key={status}>
                <h3>{status}</h3>
                <strong>{queueCount(status).toLocaleString("en-US")}</strong>
              </article>
            ),
          )}
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Model code</th>
                <th>Queue state</th>
                <th>Attempts</th>
                <th>Missing</th>
                <th>Next attempt</th>
                <th>Outcome / last error</th>
              </tr>
            </thead>
            <tbody>
              {queueRows.map((item, index) => (
                <tr key={`${String(item.model_code)}-${index}`}>
                  <td>
                    <a href={recordHref(String(item.model_code))}>
                      {String(item.model_code)}
                    </a>
                  </td>
                  <td>{String(item.status)}</td>
                  <td>{String(item.attempt_count)}</td>
                  <td>{String(item.missing_count)}</td>
                  <td>{item.next_attempt_at ? dateTime(item.next_attempt_at) : "—"}</td>
                  <td>{String(item.last_error ?? item.last_result_note ?? "—")}</td>
                </tr>
              ))}
              {!queueRows.length && (
                <tr>
                  <td colSpan={6}>No missing-field queue entries.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <h2>Public research sources</h2>
        <p className="small muted">
          Four candidate-only adapters are configured: English Wikipedia MediaWiki REST,
          the official Wikidata Query Service using exact model-number property P13351,
          GSMArena&apos;s pilot-derived API-Anything tier-1 HTML operation, and
          TechAPI&apos;s static JSON collections. The worker requires an HTTPS contact
          URL, checks robots.txt where a source requires it, restricts redirects to
          fixed HTTPS hosts and routes, applies per-host pacing/budgets, and never
          accepts visitor-supplied URLs.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Source</th>
                <th>Host</th>
                <th>State</th>
                <th>Robots</th>
                <th>Daily use</th>
                <th>Last request</th>
                <th>Control</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((source) => (
                <tr key={source.source_key}>
                  <td>{source.display_name}</td>
                  <td>{source.hostname}</td>
                  <td>{source.enabled ? source.source_status : "paused"}</td>
                  <td>
                    {source.robots_allowed === true
                      ? "Allowed"
                      : source.robots_allowed === false
                        ? "Disallowed"
                        : "Not checked"}
                    <small className="muted">
                      {source.robots_checked_at
                        ? `Checked ${dateTime(source.robots_checked_at)}`
                        : "No robots check yet"}
                    </small>
                  </td>
                  <td>
                    {source.requests_this_hour}/{source.hourly_budget} hourly ·{" "}
                    {source.requests_today}/{source.daily_budget} daily
                    <small className="muted">
                      {source.min_interval_seconds}s minimum interval
                    </small>
                  </td>
                  <td>
                    {source.last_request_at ? dateTime(source.last_request_at) : "—"}
                    {source.source_key === "techapi" && (
                      <small className="muted">
                        {source.last_success_at
                          ? `Last success ${dateTime(source.last_success_at)}`
                          : "No successful fetch yet"}
                        · {source.techapi_fresh_cache_collections}/
                        {source.techapi_cache_collections} cached collections fresh
                      </small>
                    )}
                  </td>
                  <td>
                    <form action="/api/admin/catalog/research/source" method="post">
                      <input
                        type="hidden"
                        name="source_key"
                        value={source.source_key}
                      />
                      <input
                        type="hidden"
                        name="enabled"
                        value={source.enabled ? "false" : "true"}
                      />
                      <button
                        className="button compact secondary"
                        disabled={
                          !source.enabled &&
                          (source.robots_allowed === false ||
                            source.min_interval_seconds > 35)
                        }
                      >
                        {source.enabled ? "Pause" : "Resume"}
                      </button>
                    </form>
                    {source.last_error && (
                      <small className="muted">{source.last_error}</small>
                    )}
                  </td>
                </tr>
              ))}
              {!sources.length && (
                <tr>
                  <td colSpan={7}>No public research sources configured.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="small muted">
          Wikipedia&apos;s required REST paths remain robots-gated and are not requested
          when disallowed. Wikidata candidates require one exact P13351 model-number
          match; its P4723 GSMArena phone ID may seed a fixed model-&lt;id&gt; lookup.
          GSMArena runs only after a robots check, at 15 seconds minimum between
          requests, four per hour and eight per day. Its models row must contain the
          exact model code. TechAPI is disabled by default and fetches only its
          fixed-host device-catalog identity, smartphone, SoC and GPU search JSON. Four
          collection payloads are cached for 30 days; pacing is five seconds, six
          requests/hour and twelve/day. It uses no API key. Its exact model-code match
          is candidate-grade and only empty catalog fields are proposed. All source
          values remain candidate-grade until an administrator reviews them.
        </p>
      </section>

      <section className="panel">
        <h2>TechAPI data attribution</h2>
        <p className="small muted">
          TechAPI smartphone, SoC and GPU data is licensed under Creative Commons
          Attribution-ShareAlike 4.0 International (CC BY-SA 4.0). Attribution:{" "}
          <a
            href="https://github.com/GetTechAPI/TechAPI"
            target="_blank"
            rel="noopener noreferrer"
          >
            Data from TechAPI
          </a>
          , under the{" "}
          <a
            href="https://creativecommons.org/licenses/by-sa/4.0/"
            target="_blank"
            rel="noopener noreferrer"
          >
            CC BY-SA 4.0 licence
          </a>
          . Keep this attribution and the same share-alike licence with redistributed
          adaptations. Candidates remain unverified until reviewed.
        </p>
      </section>

      <section className="panel">
        <h2>Candidate fields awaiting review</h2>
        <p className="small muted">
          Approving a field adds it to the catalog as <strong>candidate</strong> grade
          only. Existing different values are never overwritten; conflicts must be
          resolved separately.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Model</th>
                <th>Field</th>
                <th>Candidate value</th>
                <th>Grade</th>
                <th>Source / date</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {candidates.map((candidate) => (
                <tr key={`${candidate.id}-${candidate.field_name}`}>
                  <td>
                    <a href={recordHref(candidate.model_code)}>
                      {candidate.model_code}
                    </a>
                  </td>
                  <td>{candidate.field_name}</td>
                  <td>
                    <code>{showValue(candidate.candidate_value)}</code>
                    <small className="muted">{candidate.extraction_note}</small>
                  </td>
                  <td>
                    <strong>{candidate.grade}</strong>
                  </td>
                  <td>
                    <a
                      href={candidate.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {candidate.source_title}
                    </a>
                    <small className="muted">{sourceDate(candidate.source_date)}</small>
                    <small className="muted">
                      {candidate.source_license ??
                        "License metadata not supplied by API"}
                    </small>
                  </td>
                  <td>
                    <form
                      action={`/api/admin/catalog/research/candidates/${candidate.id}`}
                      method="post"
                      className="actions"
                    >
                      <input type="hidden" name="field" value={candidate.field_name} />
                      <button
                        className="button compact"
                        name="decision"
                        value="approve"
                      >
                        Accept candidate
                      </button>
                      <button
                        className="button compact secondary"
                        name="decision"
                        value="reject"
                      >
                        Reject
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
              {!candidates.length && (
                <tr>
                  <td colSpan={6}>
                    No candidate fields await review. Unknown values remain empty.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <h2>Hardware signal consistency</h2>
        <p className="small muted">
          Compares repeated, consented browser observations with source-backed catalog
          GPU, CPU-core, RAM and source-reported screen dimensions. CPU concurrency, RAM
          buckets, GPU renderer masking and display scaling are explicitly treated as
          caveats. Two independent exact-compatible signals are required for
          corroboration. The score is heuristic, not a probability; this is not identity
          proof and never changes catalog values.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Model</th>
                <th>Status</th>
                <th>Consistency score</th>
                <th>Signals</th>
                <th>Conflicts</th>
                <th>Samples</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((match) => (
                <tr key={match.id}>
                  <td>
                    <a href={recordHref(match.model_code)}>{match.model_code}</a>
                  </td>
                  <td>{match.status}</td>
                  <td>{match.confidence}%</td>
                  <td>
                    {match.compatible_count} compatible · {match.ambiguous_count}{" "}
                    ambiguous
                  </td>
                  <td>{match.conflict_count}</td>
                  <td>{match.observation_count}</td>
                  <td>
                    <details>
                      <summary>Evidence</summary>
                      <pre className="small">
                        {JSON.stringify(match.comparisons, null, 2)}
                      </pre>
                    </details>
                    <form
                      action={`/api/admin/catalog/research/matches/${match.id}`}
                      method="post"
                      className="actions"
                    >
                      <button
                        className="button compact"
                        name="decision"
                        value="acknowledged"
                      >
                        Acknowledge
                      </button>
                      <button
                        className="button compact secondary"
                        name="decision"
                        value="ignored"
                      >
                        Ignore
                      </button>
                    </form>
                    <small className="muted">
                      Last observed {dateTime(match.last_seen_at)}
                    </small>
                  </td>
                </tr>
              ))}
              {!matches.length && (
                <tr>
                  <td colSpan={7}>
                    No source-backed hardware comparisons are ready. Candidate or
                    browser-only values are not treated as manufacturer specifications.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
