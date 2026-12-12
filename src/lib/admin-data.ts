import "server-only";
import { getDatabase } from "./database";
import { recordFilter } from "./admin-filters";
import type { FieldName, Scalar, Availability } from "./device-fields";
import type { ClientHints } from "./collection-types";
export type DeviceRecord = Record<FieldName, Scalar> & {
  id: string;
  smartlink_id: string;
  smartlink_name: string;
  click_reference: string | null;
  clicked_at: Date;
  collected_at: Date | null;
  user_agent: string | null;
  consented_at: Date | null;
  fingerprint_hash: string | null;
  fingerprint_version: string | null;
  duplicate_device: boolean;
  trust_score: number | null;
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
};
const join = "FROM smartlink_clicks c JOIN smartlinks s ON s.id=c.smartlink_id";
export const pageSize = 30;
const listColumns =
  "c.id,c.clicked_at,c.smartlink_id,s.name AS smartlink_name,c.consent_status,c.risk_level,c.trust_score,c.duplicate_device,c.fingerprint_hash,c.browser_name,c.browser_version,c.application_name,c.operating_system,c.device_type,c.manufacturer,c.device_model,c.device_memory_estimate,c.screen_width,c.screen_height";
export type RecordSummary = Pick<
  DeviceRecord,
  | "id"
  | "clicked_at"
  | "smartlink_id"
  | "smartlink_name"
  | "consent_status"
  | "risk_level"
  | "trust_score"
  | "duplicate_device"
  | "fingerprint_hash"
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
    `SELECT c.*,s.name AS smartlink_name ${join} WHERE c.id=$1::uuid AND c.expires_at>now()`,
    [id],
  );
  return (rows[0] as DeviceRecord | undefined) ?? null;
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
  return (await getDatabase().query(
    `SELECT c.*,s.name AS smartlink_name,c.clicked_at::text AS cursor_time ${join} WHERE ${where}${next} ORDER BY c.clicked_at DESC,c.id DESC LIMIT 250`,
    params,
  )) as (DeviceRecord & { cursor_time: string })[];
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
};
export async function dashboard() {
  const sql = getDatabase();
  const [totals, groups, recent] = await sql.transaction(
    [
      sql`SELECT count(*)::int AS visits,
       count(*) FILTER (WHERE consent_status='accepted')::int AS records,
       count(*) FILTER (WHERE consent_status='declined')::int AS declined,
       count(DISTINCT fingerprint_hash)::int AS devices, count(*) FILTER(WHERE duplicate_device)::int AS duplicates,
       count(*) FILTER(WHERE risk_level IN ('High','Critical'))::int AS high_risk,
       count(*) FILTER(WHERE clicked_at >= (date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'))::int AS today,
       count(*) FILTER(WHERE clicked_at>=now()-interval '7 days')::int AS week,
       count(*) FILTER(WHERE clicked_at>=now()-interval '30 days')::int AS month,
       (SELECT count(*)::int FROM smartlinks) AS links,
       (SELECT count(*)::int FROM smartlinks WHERE status='active') AS active
       FROM smartlink_clicks WHERE expires_at>now()`,
      sql`WITH grouped AS (SELECT d.dimension,coalesce(d.value,'Not Available') AS label,count(*)::int AS count
      FROM smartlink_clicks c CROSS JOIN LATERAL (VALUES
      ('browser',c.browser_name),('os',c.operating_system),('device',c.device_type),('app',coalesce(c.application_name,c.webview)),
      ('manufacturer',c.manufacturer),('model',c.device_model),('ram',c.device_memory_estimate::text||' GiB'),('screen',c.screen_width::text||' × '||c.screen_height::text)) d(dimension,value)
      WHERE c.consent_status='accepted' AND c.expires_at>now() GROUP BY 1,2)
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
      | "devices"
      | "duplicates"
      | "high_risk"
      | "today"
      | "week"
      | "month"
      | "links"
      | "active",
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
