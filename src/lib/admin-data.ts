import "server-only";
import { getDatabase } from "./database";
import type { AdminFilters } from "./admin-filters";

export type AdminTopRow = { label: string; count: number };
export type AdminPageView = {
  path: string;
  viewedAt: string;
  trafficClass: string;
  referrer: string | null;
};
export type AdminRecord = {
  id: string;
  ipAddress: string | null;
  userAgent: string;
  browserName: string | null;
  browserVersion: string | null;
  osName: string | null;
  osVersion: string | null;
  deviceType: string | null;
  deviceVendor: string | null;
  deviceModel: string | null;
  inAppBrowser: string | null;
  country: string | null;
  countryCode: string | null;
  region: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  isp: string | null;
  organization: string | null;
  asn: string | null;
  networkDomain: string | null;
  proxy: boolean | null;
  vpn: boolean | null;
  tor: boolean | null;
  hosting: boolean | null;
  networkProviderStatus: string;
  trafficClass: string;
  trafficConfidence: number;
  trafficReason: string | null;
  language: string | null;
  timezone: string | null;
  screenWidth: number | null;
  screenHeight: number | null;
  consentVersion: string;
  consentedAt: string;
  firstSeen: string;
  lastSeen: string;
  updatedAt: string;
  expiresAt: string;
  detectionConfidence: unknown;
  clientHints: unknown;
  pageViews: AdminPageView[];
  pageViewCount: number;
};

type DatabaseRow = Record<string, unknown>;

function invalidRow(): never {
  throw new Error("Unexpected admin database result.");
}

function isDatabaseRow(value: unknown): value is DatabaseRow {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireRow(value: unknown): DatabaseRow {
  return isDatabaseRow(value) ? value : invalidRow();
}

function text(value: unknown): string {
  return typeof value === "string" ? value : invalidRow();
}

function nullableText(value: unknown): string | null {
  return value === null ? null : text(value);
}

function numeric(value: unknown): number {
  if (typeof value !== "number" && typeof value !== "string") return invalidRow();
  if (typeof value === "string" && value.trim() === "") return invalidRow();
  const result = Number(value);
  return Number.isFinite(result) ? result : invalidRow();
}

function count(value: unknown): number {
  const result = numeric(value);
  return Number.isSafeInteger(result) && result >= 0 ? result : invalidRow();
}

function nullableNumber(value: unknown): number | null {
  return value === null ? null : numeric(value);
}

function nullableBoolean(value: unknown): boolean | null {
  return value === null || typeof value === "boolean" ? value : invalidRow();
}

function timestamp(value: unknown): string {
  if (!(value instanceof Date) && typeof value !== "string") return invalidRow();
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : invalidRow();
}

async function queryRows<T>(
  sql: ReturnType<typeof getDatabase>,
  query: string,
  parameters: (string | number)[],
  decode: (row: DatabaseRow) => T,
): Promise<T[]> {
  const result: unknown = await sql.query(query, parameters);
  if (!Array.isArray(result)) return invalidRow();
  return result.map((row: unknown) => decode(requireRow(row)));
}

function singleRow<T>(rows: T[]): T {
  const row = rows[0];
  return rows.length === 1 && row !== undefined ? row : invalidRow();
}

function decodeSummary(row: DatabaseRow) {
  return {
    totalSessions: count(row.totalSessions),
    uniqueIps: count(row.uniqueIps),
    pageViews: count(row.pageViews),
    todayVisits: count(row.todayVisits),
  };
}

function decodeTopRow(row: DatabaseRow): AdminTopRow {
  return { label: text(row.label), count: count(row.count) };
}

const FILTER_SQL = `
  WHERE (
    $1 = ''
    OR COALESCE(s.ip_address::text, '') ILIKE '%' || $1 || '%'
    OR s.user_agent ILIKE '%' || $1 || '%'
    OR COALESCE(s.country, '') ILIKE '%' || $1 || '%'
    OR COALESCE(s.in_app_browser, '') ILIKE '%' || $1 || '%'
  )
  AND ($2 = '' OR COALESCE(s.country_code, '') = $2)
  AND ($3 = '' OR COALESCE(s.in_app_browser, '') ILIKE '%' || $3 || '%')
  AND ($4 = '' OR s.traffic_class = $4)
  AND s.last_seen >= ($5::date::timestamp AT TIME ZONE 'UTC')
  AND s.last_seen < (($6::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'UTC')
`;

function filterParameters(filters: AdminFilters): string[] {
  return [
    filters.q,
    filters.country,
    filters.app,
    filters.traffic,
    filters.from,
    filters.to,
  ];
}

function decodePageView(value: unknown): AdminPageView {
  const row = requireRow(value);
  return {
    path: text(row.path),
    viewedAt: timestamp(row.viewedAt),
    trafficClass: text(row.trafficClass),
    referrer: nullableText(row.referrer),
  };
}

function normalizePageViews(value: unknown): AdminPageView[] {
  const parsed: unknown = typeof value === "string" ? JSON.parse(value) : value;
  if (!Array.isArray(parsed)) return invalidRow();
  return parsed.map(decodePageView);
}

function decodeIdentity(row: DatabaseRow) {
  return {
    id: text(row.id),
    ipAddress: nullableText(row.ipAddress),
    userAgent: text(row.userAgent),
    browserName: nullableText(row.browserName),
    browserVersion: nullableText(row.browserVersion),
    osName: nullableText(row.osName),
    osVersion: nullableText(row.osVersion),
    deviceType: nullableText(row.deviceType),
    deviceVendor: nullableText(row.deviceVendor),
    deviceModel: nullableText(row.deviceModel),
    inAppBrowser: nullableText(row.inAppBrowser),
  };
}

function decodeNetwork(row: DatabaseRow) {
  return {
    country: nullableText(row.country),
    countryCode: nullableText(row.countryCode),
    region: nullableText(row.region),
    city: nullableText(row.city),
    latitude: nullableNumber(row.latitude),
    longitude: nullableNumber(row.longitude),
    isp: nullableText(row.isp),
    organization: nullableText(row.organization),
    asn: nullableText(row.asn),
    networkDomain: nullableText(row.networkDomain),
    proxy: nullableBoolean(row.proxy),
    vpn: nullableBoolean(row.vpn),
    tor: nullableBoolean(row.tor),
    hosting: nullableBoolean(row.hosting),
    networkProviderStatus: text(row.networkProviderStatus),
  };
}

function decodeContext(row: DatabaseRow) {
  return {
    trafficClass: text(row.trafficClass),
    trafficConfidence: count(row.trafficConfidence),
    trafficReason: nullableText(row.trafficReason),
    language: nullableText(row.language),
    timezone: nullableText(row.timezone),
    screenWidth: nullableNumber(row.screenWidth),
    screenHeight: nullableNumber(row.screenHeight),
    consentVersion: text(row.consentVersion),
    consentedAt: timestamp(row.consentedAt),
    firstSeen: timestamp(row.firstSeen),
    lastSeen: timestamp(row.lastSeen),
    updatedAt: timestamp(row.updatedAt),
    expiresAt: timestamp(row.expiresAt),
    detectionConfidence: row.detectionConfidence,
    clientHints: row.clientHints,
    pageViews: normalizePageViews(row.pageViews),
    pageViewCount: count(row.pageViewCount),
  };
}

function decodeRecord(row: DatabaseRow): AdminRecord {
  return { ...decodeIdentity(row), ...decodeNetwork(row), ...decodeContext(row) };
}

export async function getAdminDashboard(filters: AdminFilters) {
  const sql = getDatabase();
  const [summaryRows, browsers, apps, countries, traffic] = await Promise.all([
    queryRows(
      sql,
      `SELECT
        (SELECT COUNT(*) FROM visitor_sessions
          WHERE last_seen >= ($1::date::timestamp AT TIME ZONE 'UTC') AND last_seen < (($2::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'UTC')) AS "totalSessions",
        (SELECT COUNT(DISTINCT ip_address) FROM visitor_sessions
          WHERE last_seen >= ($1::date::timestamp AT TIME ZONE 'UTC') AND last_seen < (($2::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'UTC')) AS "uniqueIps",
        (SELECT COUNT(*) FROM page_views
          WHERE viewed_at >= ($1::date::timestamp AT TIME ZONE 'UTC') AND viewed_at < (($2::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'UTC')) AS "pageViews",
        (SELECT COUNT(*) FROM visitor_sessions WHERE first_seen >= (date_trunc('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')) AS "todayVisits"`,
      [filters.from, filters.to],
      decodeSummary,
    ),
    getTopRows(sql, "browser_name", filters),
    getTopRows(sql, "in_app_browser", filters),
    getTopRows(sql, "country", filters),
    getTrafficRows(sql, filters),
  ]);
  return {
    ...singleRow(summaryRows),
    browsers,
    apps,
    countries,
    traffic,
  };
}

async function getTopRows(
  sql: ReturnType<typeof getDatabase>,
  field: "browser_name" | "in_app_browser" | "country",
  filters: AdminFilters,
): Promise<AdminTopRow[]> {
  const allowedFields = ["browser_name", "in_app_browser", "country"];
  if (!allowedFields.includes(field)) return [];
  return queryRows(
    sql,
    `SELECT COALESCE(${field}, 'Unknown') AS label, COUNT(*) AS count
     FROM visitor_sessions
     WHERE last_seen >= ($1::date::timestamp AT TIME ZONE 'UTC') AND last_seen < (($2::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'UTC')
     GROUP BY 1 ORDER BY count DESC, label ASC LIMIT 5`,
    [filters.from, filters.to],
    decodeTopRow,
  );
}

async function getTrafficRows(
  sql: ReturnType<typeof getDatabase>,
  filters: AdminFilters,
): Promise<AdminTopRow[]> {
  return queryRows(
    sql,
    `SELECT traffic_class AS label, COUNT(*) AS count
     FROM visitor_sessions
     WHERE last_seen >= ($1::date::timestamp AT TIME ZONE 'UTC') AND last_seen < (($2::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'UTC')
     GROUP BY traffic_class ORDER BY count DESC`,
    [filters.from, filters.to],
    decodeTopRow,
  );
}

const RECORD_SELECT = `
  SELECT
    s.id::text AS id, s.ip_address::text AS "ipAddress", s.user_agent AS "userAgent",
    s.browser_name AS "browserName", s.browser_version AS "browserVersion",
    s.os_name AS "osName", s.os_version AS "osVersion",
    s.device_type AS "deviceType", s.device_vendor AS "deviceVendor",
    s.device_model AS "deviceModel", s.in_app_browser AS "inAppBrowser",
    s.country, s.country_code AS "countryCode", s.region, s.city,
    s.latitude, s.longitude, s.isp, s.organization, s.asn,
    s.network_domain AS "networkDomain", s.proxy, s.vpn, s.tor, s.hosting,
    s.network_provider_status AS "networkProviderStatus",
    s.traffic_class AS "trafficClass", s.traffic_confidence AS "trafficConfidence",
    s.traffic_reason AS "trafficReason", s.language, s.timezone,
    s.screen_width AS "screenWidth", s.screen_height AS "screenHeight",
    s.consent_version AS "consentVersion", s.consented_at AS "consentedAt",
    s.first_seen AS "firstSeen", s.last_seen AS "lastSeen",
    s.updated_at AS "updatedAt", s.expires_at AS "expiresAt",
    s.detection_confidence AS "detectionConfidence", s.client_hints AS "clientHints",
    COALESCE((
      SELECT json_agg(json_build_object(
        'path', p.path, 'viewedAt', p.viewed_at,
        'trafficClass', p.traffic_class, 'referrer', p.referrer
      ) ORDER BY p.viewed_at DESC)
      FROM page_views p WHERE p.session_id = s.id
    ), '[]'::json) AS "pageViews",
    (SELECT COUNT(*) FROM page_views p WHERE p.session_id = s.id) AS "pageViewCount"
  FROM visitor_sessions s
`;

export async function getAdminRecords(filters: AdminFilters, pageSize = 25) {
  const sql = getDatabase();
  const limit = Math.max(1, Math.min(10000, pageSize));
  const offset = (filters.page - 1) * limit;
  const params = filterParameters(filters);
  const [countRows, recordRows] = await Promise.all([
    queryRows(
      sql,
      `SELECT COUNT(*) AS total FROM visitor_sessions s ${FILTER_SQL}`,
      params,
      (row) => count(row.total),
    ),
    queryRows(
      sql,
      `${RECORD_SELECT} ${FILTER_SQL}
       ORDER BY s.last_seen DESC, s.id DESC LIMIT $7 OFFSET $8`,
      [...params, limit, offset],
      decodeRecord,
    ),
  ]);
  return { records: recordRows, total: singleRow(countRows), pageSize: limit };
}

export async function deleteAdminRecord(
  id: string,
  actorEmail: string,
): Promise<boolean> {
  const sql = getDatabase();
  const rows = await queryRows(
    sql,
    `WITH deleted AS (
       DELETE FROM visitor_sessions WHERE id = $1::uuid RETURNING id
     ), audit AS (
       INSERT INTO admin_audit_events (actor_email, action, target_session_id)
       SELECT $2, 'record_deleted', id FROM deleted
       RETURNING id
     )
     SELECT id::text AS id FROM deleted`,
    [id, actorEmail],
    (row) => text(row.id),
  );
  return rows.length > 0;
}

export async function writeAdminAudit(
  actorEmail: string,
  action: "login_success" | "login_failure" | "logout",
): Promise<void> {
  const sql = getDatabase();
  await sql`
    INSERT INTO admin_audit_events (actor_email, action, expires_at)
    VALUES (${actorEmail}, ${action}, NOW() + INTERVAL '90 days')
  `;
}

export function isValidRecordId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}
