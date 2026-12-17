import "server-only";
import { getDatabase } from "./database";
import { isUuid } from "./validation";
import { pageSize, type DeviceRecord } from "./admin-data";

export const validFingerprint = (id: string) => /^(?:[vf])?[a-f0-9]{64}$/.test(id);
export type DeviceSummary = {
  group_id: string;
  grouping_method: "First-party visitor cookie" | "Fingerprint v1";
  first_seen: Date;
  last_seen: Date;
  visits: number;
  smartlinks: number;
  trust_score: number | null;
  risk_level: string | null;
  browser_name: string | null;
  operating_system: string | null;
  device_model: string | null;
};
const sortOrders = {
  recent: "d.last_seen DESC",
  first: "d.first_seen ASC",
  visits: "d.visits DESC",
  trust: "d.trust_score ASC NULLS LAST",
} as const;
export function deviceFilters(params: URLSearchParams) {
  const q = (params.get("q") ?? "").trim(),
    risk = params.get("risk") ?? "",
    smartlink = params.get("smartlink") ?? "",
    repeats = params.get("repeats") ?? "";
  const sort = params.get("sort") || "recent";
  if (
    q.length > 200 ||
    /[\p{Cc}\p{Cs}]/u.test(q) ||
    (risk && !["Low", "Medium", "High", "Critical"].includes(risk)) ||
    (smartlink && !isUuid(smartlink)) ||
    !["", "returning", "single"].includes(repeats) ||
    !Object.hasOwn(sortOrders, sort)
  )
    throw new Error("Check the device filters and sort order.");
  return {
    q,
    risk,
    smartlink,
    repeats,
    order: sortOrders[sort as keyof typeof sortOrders],
  };
}
export function pageNumber(value: string | null | undefined) {
  return value && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
}
export async function listDevices(f: ReturnType<typeof deviceFilters>, page: number) {
  const sql = getDatabase();
  const source = `WITH active AS MATERIALIZED (
    SELECT c.id,
      CASE WHEN c.visitor_cookie_hash IS NOT NULL THEN 'v' || c.visitor_cookie_hash
        ELSE 'f' || c.fingerprint_hash END AS group_id,
      CASE WHEN c.visitor_cookie_hash IS NOT NULL THEN 'First-party visitor cookie'
        ELSE 'Fingerprint v1' END AS grouping_method,
      c.clicked_at,c.smartlink_id,c.fingerprint_hash,c.trust_score,c.risk_level,c.browser_name,c.device_model,c.operating_system,s.name
    FROM smartlink_clicks c JOIN smartlinks s ON s.id=c.smartlink_id
    WHERE coalesce(c.visitor_cookie_hash,c.fingerprint_hash) IS NOT NULL AND c.expires_at>now()
  ), history AS (
    SELECT group_id,grouping_method,min(clicked_at) first_seen,max(clicked_at) last_seen,
      count(*)::int visits,count(DISTINCT smartlink_id)::int smartlinks
    FROM active GROUP BY group_id,grouping_method
    HAVING ($1::text='' OR bool_or(strpos(lower(concat_ws(' ',group_id,fingerprint_hash,name,browser_name,device_model,operating_system)),lower($1))>0))
      AND ($2::uuid IS NULL OR bool_or(smartlink_id=$2))
  ), latest AS (
    SELECT DISTINCT ON (group_id) group_id,grouping_method,trust_score,risk_level,browser_name,operating_system,device_model
    FROM active ORDER BY group_id,clicked_at DESC,id DESC
  ), d AS (
    SELECT h.*,l.trust_score,l.risk_level,l.browser_name,l.operating_system,l.device_model
    FROM history h JOIN latest l USING(group_id,grouping_method)
  )`;
  const filter = ` FROM d WHERE ($3::text='' OR d.risk_level=$3) AND ($4::text='' OR ($4='returning' AND d.visits>1) OR ($4='single' AND d.visits=1))`;
  const args = [f.q, f.smartlink || null, f.risk, f.repeats];
  const [count, rows] = await sql.transaction(
    [
      sql.query(source + " SELECT count(*)::int AS total" + filter, args),
      sql.query(
        source +
          " SELECT *" +
          filter +
          ` ORDER BY ${f.order},d.group_id LIMIT ${pageSize} OFFSET $5`,
        [...args, (page - 1) * pageSize],
      ),
    ],
    { isolationLevel: "RepeatableRead", readOnly: true },
  );
  return { total: Number(count[0].total), devices: rows as DeviceSummary[] };
}

function groupSelector(hash: string) {
  if (hash.startsWith("v"))
    return { value: hash.slice(1), where: "visitor_cookie_hash=$1" };
  if (hash.startsWith("f"))
    return {
      value: hash.slice(1),
      where: "visitor_cookie_hash IS NULL AND fingerprint_hash=$1",
    };
  // Keep previously bookmarked fingerprint detail URLs working.
  return { value: hash, where: "fingerprint_hash=$1" };
}

export async function deviceDetail(hash: string, page: number) {
  const sql = getDatabase();
  const selector = groupSelector(hash);
  const [latest, ips, links, history] = await sql.transaction(
    [
      sql.query(
        `SELECT c.*,(c.visitor_cookie_hash IS NOT NULL) AS visitor_cookie_group,
          s.name AS smartlink_name,min(c.clicked_at) OVER() first_seen,
          max(c.clicked_at) OVER() last_seen,count(*) OVER()::int visits
         FROM smartlink_clicks c JOIN smartlinks s ON s.id=c.smartlink_id
         WHERE ${selector.where} AND c.expires_at>now()
         ORDER BY c.clicked_at DESC,c.id DESC LIMIT 1`,
        [selector.value],
      ),
      sql.query(
        `SELECT host(ip_address) AS address,min(clicked_at) first_seen,max(clicked_at) last_seen,count(*)::int visits
         FROM smartlink_clicks WHERE ${selector.where} AND ip_address IS NOT NULL AND expires_at>now()
         GROUP BY ip_address ORDER BY last_seen DESC,address`,
        [selector.value],
      ),
      sql.query(
        `SELECT s.id,s.name,count(*)::int visits FROM smartlink_clicks c
         JOIN smartlinks s ON s.id=c.smartlink_id WHERE ${selector.where} AND c.expires_at>now()
         GROUP BY s.id,s.name ORDER BY s.name,s.id`,
        [selector.value],
      ),
      sql.query(
        `SELECT c.id,c.clicked_at,s.name AS smartlink_name,c.consent_status,c.trust_score,
          c.trust_score_version,c.risk_level,c.duplicate_device,c.fingerprint_v2_version,
          (c.fingerprint_v2_hash IS NOT NULL) AS fingerprint_v2_available,
          c.fingerprint_v2_duplicate_candidate,c.fingerprint_v2_match_count
         FROM smartlink_clicks c JOIN smartlinks s ON s.id=c.smartlink_id
         WHERE ${selector.where} AND c.expires_at>now()
         ORDER BY c.clicked_at DESC,c.id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
        [selector.value],
      ),
    ],
    { isolationLevel: "RepeatableRead", readOnly: true },
  );
  if (!latest.length) return null;
  const latestRecord = { ...latest[0] } as DeviceRecord & {
    fingerprint_v2_hash?: string | null;
    visitor_cookie_hash?: string | null;
    visitor_cookie_group: boolean;
    first_seen: Date;
    last_seen: Date;
    visits: number;
  };
  delete latestRecord.fingerprint_v2_hash;
  latestRecord.visitor_cookie_grouped = latestRecord.visitor_cookie_group;
  delete latestRecord.visitor_cookie_hash;
  return {
    latest: latestRecord,
    groupingMethod: latestRecord.visitor_cookie_group
      ? "First-party visitor cookie"
      : "Fingerprint v1",
    ips: ips as {
      address: string;
      first_seen: Date;
      last_seen: Date;
      visits: number;
    }[],
    links: links as { id: string; name: string; visits: number }[],
    history: history as {
      id: string;
      clicked_at: Date;
      smartlink_name: string;
      consent_status: string;
      trust_score: number | null;
      trust_score_version: string | null;
      risk_level: string | null;
      duplicate_device: boolean;
      fingerprint_v2_version: string | null;
      fingerprint_v2_available: boolean;
      fingerprint_v2_duplicate_candidate: boolean;
      fingerprint_v2_match_count: number;
    }[],
  };
}
export async function deleteDevice(hash: string, actor: string) {
  const sql = getDatabase();
  const selector = groupSelector(hash);
  const result = await sql.query(
    `WITH deleted AS (DELETE FROM smartlink_clicks WHERE ${selector.where} RETURNING id)
     INSERT INTO admin_audit_events(actor_email,action,target_record_id)
     SELECT $2,'record_deleted',id FROM deleted RETURNING id`,
    [selector.value, actor],
  );
  return result.length > 0;
}
