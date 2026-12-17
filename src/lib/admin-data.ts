import "server-only";
import { getDatabase } from "./database";
import { PUBLIC_AUTO_SLUG_CAPACITY } from "./shortener-shared";
import { recordFilter } from "./admin-filters";
import type { FieldName, Scalar, Availability } from "./device-fields";
import type { ClientHints } from "./collection-types";

export type DeviceRecord = Record<FieldName, Scalar> & {
  id: string;
  smartlink_id: string;
  smartlink_name: string;
  smartlink_source: "admin_created" | "public_shortener";
  click_reference: string | null;
  clicked_at: Date;
  collected_at: Date | null;
  user_agent: string | null;
  consented_at: Date | null;
  fingerprint_hash: string | null;
  fingerprint_version: string | null;
  fingerprint_v2_version: string | null;
  fingerprint_v2_available: boolean;
  fingerprint_v2_duplicate_candidate: boolean;
  fingerprint_v2_match_count: number;
  fingerprint_v2_signal_count: number;
  fingerprint_v2_signals: Record<string, unknown>;
  duplicate_device: boolean;
  trust_score: number | null;
  trust_score_version: string | null;
  trust_evidence_categories: string[];
  risk_level: string | null;
  positive_reasons: string[];
  negative_reasons: string[];
  risk_explanation: string | null;
  ip_address: string | null;
  raw_payload: Record<string, unknown> | null;
  normalized_signals: Record<string, unknown> | null;
  expires_at: Date;
  consent_status: string;
  notice_revision: number | null;
  consent_notice: string | null;
  client_hints: ClientHints;
  detection_sources: Record<string, string>;
  detection_confidence: Record<string, string | null>;
  availability: Record<string, Availability>;
  advanced_signals: Record<string, unknown>;
  deep_ua_signals: Record<string, unknown>;
  vercel_metadata: Record<string, unknown>;
  visitor_cookie_hash?: string | null;
  visitor_cookie_grouped?: boolean;
  device_group_id?: string | null;
  request_metadata: Record<string, unknown>;
};

const join = "FROM smartlink_clicks c JOIN smartlinks s ON s.id=c.smartlink_id";
export const pageSize = 30;
const listColumns =
  "c.id,c.clicked_at,c.smartlink_id,s.name AS smartlink_name,s.source AS smartlink_source,c.consent_status,c.risk_level,c.trust_score,c.trust_score_version,c.duplicate_device,c.fingerprint_hash,c.fingerprint_v2_version,(c.fingerprint_v2_hash IS NOT NULL) AS fingerprint_v2_available,c.fingerprint_v2_duplicate_candidate,c.fingerprint_v2_match_count,c.fingerprint_v2_signal_count,c.browser_name,c.browser_version,c.application_name,c.operating_system,c.device_type,c.manufacturer,c.device_model,c.device_memory_estimate,c.screen_width,c.screen_height";

export type RecordSummary = Pick<
  DeviceRecord,
  | "id"
  | "clicked_at"
  | "smartlink_id"
  | "smartlink_name"
  | "smartlink_source"
  | "consent_status"
  | "risk_level"
  | "trust_score"
  | "trust_score_version"
  | "duplicate_device"
  | "fingerprint_hash"
  | "fingerprint_v2_version"
  | "fingerprint_v2_available"
  | "fingerprint_v2_duplicate_candidate"
  | "fingerprint_v2_match_count"
  | "fingerprint_v2_signal_count"
  | "browser_name"
  | "browser_version"
  | "application_name"
  | "operating_system"
  | "device_type"
  | "manufacturer"
  | "device_model"
  | "device_memory_estimate"
  | "screen_width"
  | "screen_height"
>;

export async function listRecords(
  filter: ReturnType<typeof recordFilter>,
  page: number,
) {
  const sql = getDatabase(),
    { args, where } = filter;
  const [counts, records] = await sql.transaction(
    [
      sql.query(`SELECT count(*)::int AS total ${join} WHERE ${where}`, args),
      sql.query(
        `SELECT ${listColumns} ${join} WHERE ${where} ORDER BY c.clicked_at DESC,c.id DESC LIMIT ${pageSize} OFFSET $${args.length + 1}`,
        [...args, (page - 1) * pageSize],
      ),
    ],
    { isolationLevel: "RepeatableRead", readOnly: true },
  );
  return { records: records as RecordSummary[], total: counts[0].total as number };
}

export async function singleRecord(id: string) {
  const rows = await getDatabase().query(
    `SELECT c.*,s.name AS smartlink_name,s.source AS smartlink_source,
      (c.fingerprint_v2_hash IS NOT NULL) AS fingerprint_v2_available,
      (c.visitor_cookie_hash IS NOT NULL) AS visitor_cookie_grouped,
      CASE WHEN c.visitor_cookie_hash IS NOT NULL THEN 'v' || c.visitor_cookie_hash
        WHEN c.fingerprint_hash IS NOT NULL THEN 'f' || c.fingerprint_hash ELSE NULL END AS device_group_id
     ${join} WHERE c.id=$1::uuid AND c.expires_at>now()`,
    [id],
  );
  if (!rows[0]) return null;
  const safeRecord = {
    ...(rows[0] as DeviceRecord & { fingerprint_v2_hash?: string | null }),
  };
  delete safeRecord.fingerprint_v2_hash;
  safeRecord.visitor_cookie_grouped = Boolean(safeRecord.visitor_cookie_hash);
  delete safeRecord.visitor_cookie_hash;
  return safeRecord as DeviceRecord;
}

export async function exportBatch(
  filter: ReturnType<typeof recordFilter>,
  cursor?: { time: string; id: string },
) {
  const { where, args } = filter,
    params = [...args];
  const next = cursor
    ? ` AND (c.clicked_at,c.id)<($${args.length + 1}::timestamptz,$${args.length + 2}::uuid)`
    : "";
  if (cursor) params.push(cursor.time, cursor.id);
  // Preserve PostgreSQL's microseconds for keyset pagination, including same-millisecond rows.
  const rows = (await getDatabase().query(
    `SELECT c.*,s.name AS smartlink_name,s.source AS smartlink_source,c.clicked_at::text AS cursor_time,
      (c.fingerprint_v2_hash IS NOT NULL) AS fingerprint_v2_available,
      (c.visitor_cookie_hash IS NOT NULL) AS visitor_cookie_grouped
      ${join} WHERE ${where}${next} ORDER BY c.clicked_at DESC,c.id DESC LIMIT 250`,
    params,
  )) as (DeviceRecord & {
    cursor_time: string;
    fingerprint_v2_hash?: string | null;
  })[];
  return rows.map((record) => {
    const safeRecord = { ...record };
    const metadata = safeRecord.vercel_metadata;
    const hasVisitorCookie = Boolean(safeRecord.visitor_cookie_hash);
    delete safeRecord.visitor_cookie_hash;
    safeRecord.visitor_cookie_grouped = hasVisitorCookie;
    delete safeRecord.device_group_id;
    delete safeRecord.fingerprint_v2_hash;
    // Exports contain comparison status and coarse geo only, not internal HMAC material or TLS digests.
    safeRecord.fingerprint_v2_signals = {};
    safeRecord.vercel_metadata =
      ["accepted", "server_only"].includes(safeRecord.consent_status)
        ? {
            ipCountry: metadata?.ipCountry ?? null,
            ipRegion: metadata?.ipRegion ?? null,
            ipTimezone: metadata?.ipTimezone ?? null,
          }
        : {};
    return safeRecord;
  });
}

export const distributions = {
  browser: "Browser",
  os: "Operating system",
  device: "Device category",
  app: "In-app browser",
  manufacturer: "Manufacturer",
  model: "Device model",
  ram: "Approximate RAM",
  screen: "Screen resolution",
  risk: "Trust risk level",
};

export async function dashboard() {
  const sql = getDatabase();
  const [totals, groups, recent] = await sql.transaction(
    [
      sql`SELECT count(*)::int AS visits,
       count(*) FILTER (WHERE consent_status='accepted')::int AS records,
       count(*) FILTER (WHERE consent_status='declined')::int AS declined,
       count(*) FILTER (WHERE consent_status='server_only')::int AS server_only,
       count(DISTINCT coalesce(visitor_cookie_hash,fingerprint_hash))::int AS devices,
       count(*) FILTER(WHERE duplicate_device)::int AS duplicates,
       count(*) FILTER(WHERE risk_level IN ('High','Critical'))::int AS high_risk,
       count(*) FILTER(WHERE clicked_at >= (date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'))::int AS today,
       count(*) FILTER(WHERE clicked_at>=now()-interval '7 days')::int AS week,
       count(*) FILTER(WHERE clicked_at>=now()-interval '30 days')::int AS month,
       count(*) FILTER(WHERE consent_status='accepted' AND fingerprint_v2_version='v2')::int AS v2_evaluated,
       count(*) FILTER(WHERE consent_status='accepted' AND fingerprint_v2_hash IS NOT NULL)::int AS v2_available,
       count(*) FILTER(WHERE consent_status='accepted' AND fingerprint_v2_duplicate_candidate)::int AS v2_candidates,
       count(*) FILTER(WHERE consent_status='accepted' AND fingerprint_hash IS NOT NULL AND fingerprint_v2_hash IS NOT NULL)::int AS v1_v2_comparable,
       count(*) FILTER(WHERE consent_status='accepted' AND fingerprint_hash IS NOT NULL AND fingerprint_v2_hash IS NOT NULL AND duplicate_device=fingerprint_v2_duplicate_candidate)::int AS v1_v2_agree,
       (SELECT count(*)::int FROM smartlinks) AS links,
       (SELECT count(*)::int FROM smartlinks WHERE status='active' AND archived_at IS NULL AND deleted_at IS NULL) AS active,
       (SELECT count(*)::int FROM smartlinks WHERE status='inactive' AND deleted_at IS NULL) AS disabled,
       (SELECT count(*)::int FROM smartlink_abuse_reports WHERE status='pending' AND expires_at>now()) AS pending_reports,
       (SELECT count(*)::int FROM smartlinks WHERE source='admin_created') AS admin_links,
       (SELECT count(*)::int FROM smartlinks WHERE source='public_shortener') AS public_links,
       (SELECT count(*)::int FROM smartlinks WHERE created_at >= (date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')) AS links_today,
       (SELECT count(*)::int FROM smartlinks WHERE created_at >= now()-interval '7 days') AS links_week,
       (SELECT count(*)::int FROM smartlinks WHERE created_at >= now()-interval '30 days') AS links_month,
       (SELECT count(*)::int FROM smartlinks WHERE deleted_at IS NULL AND archived_at IS NULL
         AND ((expires_at IS NOT NULL AND expires_at<=now()) OR (scheduled_end_at IS NOT NULL AND scheduled_end_at<=now()))) AS expired_links,
       (SELECT count(*)::int FROM smartlinks WHERE archived_at IS NOT NULL AND deleted_at IS NULL) AS archived_links,
       (SELECT coalesce(sum(completed_visits),0)::bigint FROM smartlinks WHERE deleted_at IS NULL) AS completed_visits,
       (SELECT count(*)::int FROM smartlink_qr_events WHERE event_type='completed_visit') AS qr_completed_visits,
       (SELECT count(*)::int FROM smartlink_qr_events WHERE event_type='created') AS qr_created,
       (SELECT count(*)::int FROM smartlink_qr_events WHERE event_type='downloaded') AS qr_downloads,
       (SELECT count(*)::int FROM smartlinks WHERE source='public_shortener' AND created_at >= (date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')) AS public_creations_today,
       (SELECT count(*)::int FROM smartlink_bulk_jobs WHERE job_type='url_import') AS bulk_import_jobs,
       (SELECT count(*)::int FROM smartlink_bulk_jobs WHERE job_type='url_import' AND status IN ('queued','running')) AS bulk_jobs_active,
       (SELECT count(*)::int FROM smartlinks WHERE deleted_at IS NULL AND security_status IN ('suspicious','quarantined','blocked')) AS suspicious_links,
       (SELECT count(*)::int FROM smartlink_security_events WHERE created_at>=now()-interval '90 days' AND expires_at>now()) AS security_events,
       pg_database_size(current_database())::bigint AS database_bytes,
       1::int AS database_healthy,
       (SELECT greatest(0,${PUBLIC_AUTO_SLUG_CAPACITY}-count(*)::int) FROM smartlinks
         WHERE length(slug)=4 AND slug ~ '^[34679CdfHjKmnPrUvWxY]{4}$'
           AND slug ~ '[A-Z]' AND slug ~ '[a-z]' AND slug ~ '[0-9]') AS remaining_slug_capacity
       FROM smartlink_clicks WHERE expires_at>now()`,
      sql`WITH grouped AS (SELECT d.dimension,coalesce(d.value,'Not Available') AS label,count(*)::int AS count
      FROM smartlink_clicks c CROSS JOIN LATERAL (VALUES
      ('browser',c.browser_name),('os',c.operating_system),('device',c.device_type),('app',coalesce(c.application_name,c.webview)),
      ('manufacturer',c.manufacturer),('model',c.device_model),('ram',c.device_memory_estimate::text||' GiB'),('screen',c.screen_width::text||' × '||c.screen_height::text),('risk',c.risk_level)) d(dimension,value)
      WHERE c.consent_status IN ('accepted','server_only') AND c.expires_at>now() GROUP BY 1,2)
      SELECT dimension,label,count FROM grouped ORDER BY dimension,count DESC,label`,
      sql.query(
        `SELECT ${listColumns} ${join} WHERE c.expires_at>now() ORDER BY c.clicked_at DESC,c.id DESC LIMIT 10`,
      ),
    ],
    { isolationLevel: "RepeatableRead", readOnly: true },
  );
  return {
    totals: totals[0] as Record<
      | "visits"
      | "records"
      | "declined"
      | "server_only"
      | "devices"
      | "duplicates"
      | "high_risk"
      | "today"
      | "week"
      | "month"
      | "v2_evaluated"
      | "v2_available"
      | "v2_candidates"
      | "v1_v2_comparable"
      | "v1_v2_agree"
      | "links"
      | "active"
      | "disabled"
      | "pending_reports"
      | "admin_links"
      | "public_links"
      | "links_today"
      | "links_week"
      | "links_month"
      | "expired_links"
      | "archived_links"
      | "completed_visits"
      | "qr_completed_visits"
      | "qr_created"
      | "qr_downloads"
      | "public_creations_today"
      | "bulk_import_jobs"
      | "bulk_jobs_active"
      | "suspicious_links"
      | "security_events"
      | "database_bytes"
      | "database_healthy"
      | "remaining_slug_capacity",
      number
    >,
    recent: recent as RecordSummary[],
    groups: groups as { dimension: string; label: string; count: number }[],
  };
}

export async function deleteAdminRecord(id: string, actorEmail: string) {
  const rows =
    await getDatabase()`WITH deleted AS (DELETE FROM smartlink_clicks WHERE id=${id}::uuid RETURNING id)
    INSERT INTO admin_audit_events(actor_email,action,target_record_id) SELECT ${actorEmail},'record_deleted',id FROM deleted RETURNING id`;
  return rows.length > 0;
}

export async function writeAdminAudit(
  actorEmail: string,
  action: "login_success" | "login_failure" | "logout",
) {
  await getDatabase()`INSERT INTO admin_audit_events(actor_email,action) VALUES (${actorEmail},${action})`;
}
