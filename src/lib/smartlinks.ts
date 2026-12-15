import "server-only";
import { randomBytes } from "node:crypto";
import { getDatabase } from "./database";
import { destinationUrl, isObject, onlyKeys } from "./validation";
import { generateAutomaticSlug, publicDestinationUrl } from "./shortener-rules";
import {
  isReservedRoute,
  isValidAutomaticSlug,
  isValidCustomAlias,
  PUBLIC_AUTO_SLUG_CAPACITY,
} from "./shortener-shared";
export type Smartlink = {
  id: string;
  name: string;
  slug: string;
  destination_url: string;
  fallback_url: string;
  status: "active" | "inactive";
  link_revision: number;
  created_at: Date;
  updated_at: Date;
  source: "admin_created" | "public_shortener";
  internal_number: number | null;
  is_custom_alias: boolean;
};
export type Settings = {
  notice_extra: string;
  retention_days: number;
  collection_enabled: boolean;
  revision: number;
};
export type ManagedLink = Smartlink & {
  records: number;
  week: number;
  latest: Date | null;
  consented: number;
  declined: number;
  serverOnly: number;
  devices: number;
  duplicates: number;
  scored: number;
  fingerprinted: number;
  mean_trust: number | null;
};
const validSlug = (s: unknown): s is string =>
  typeof s === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(s);
export function linkInput(value: unknown, creating = false) {
  if (
    !isObject(value) ||
    !onlyKeys(value, [
      "name",
      "destination_url",
      "fallback_url",
      "status",
      ...(creating ? ["slug"] : []),
    ])
  )
    return null;
  const url = destinationUrl(value.destination_url);
  const fallback =
    value.fallback_url === undefined ? undefined : destinationUrl(value.fallback_url);
  if (value.slug !== undefined && !validSlug(value.slug)) return null;
  if (
    typeof value.name !== "string" ||
    !value.name.trim() ||
    value.name.length > 120 ||
    /[\p{Cc}\p{Cs}]/u.test(value.name) ||
    !url ||
    fallback === null ||
    (value.status !== "active" && value.status !== "inactive")
  )
    return null;
  return {
    name: value.name.trim(),
    url,
    fallback,
    slug: typeof value.slug === "string" ? value.slug : undefined,
    status: value.status,
  };
}
export function settingsInput(value: unknown) {
  if (
    !isObject(value) ||
    !onlyKeys(value, ["notice_extra", "retention_days", "collection_enabled"])
  )
    return null;
  if (
    typeof value.notice_extra !== "string" ||
    value.notice_extra.length > 400 ||
    /[\p{Cs}\u0000]/u.test(value.notice_extra) ||
    typeof value.retention_days !== "number" ||
    !Number.isInteger(value.retention_days) ||
    value.retention_days < 1 ||
    value.retention_days > 365 ||
    typeof value.collection_enabled !== "boolean"
  )
    return null;
  return {
    notice_extra: value.notice_extra.trim(),
    retention_days: value.retention_days,
    collection_enabled: value.collection_enabled,
  };
}
type LinkInput = NonNullable<ReturnType<typeof linkInput>>;
export async function createLink(v: LinkInput) {
  const sql = getDatabase();
  for (let attempt = 0; attempt < 3; attempt++) {
    const rows =
      await sql`INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status) VALUES (${v.name},${v.slug ?? randomBytes(12).toString("base64url")},${v.url},${v.fallback ?? v.url},${v.status}) ON CONFLICT DO NOTHING RETURNING id,slug`;
    if (rows.length) return rows[0] as { id: string; slug: string };
    if (v.slug) return null;
  }
  throw new Error("Could not allocate a unique link.");
}
export async function updateLink(id: string, v: LinkInput) {
  const sql = getDatabase();
  const existing = await sql`SELECT source FROM smartlinks WHERE id=${id}::uuid`;
  if (!existing.length) return false;
  if (existing[0].source === "public_shortener" && !publicDestinationUrl(v.url))
    throw new Error(
      "Public short URLs require a valid public HTTP or HTTPS destination.",
    );
  return (
    (
      await sql`UPDATE smartlinks
        SET name=${v.name},
            destination_url=${v.url},
            fallback_url=CASE WHEN source='public_shortener' THEN ${v.url}
              ELSE coalesce(${v.fallback ?? null},fallback_url) END,
            status=${v.status},
            link_revision=link_revision+1,
            updated_at=now()
        WHERE id=${id}::uuid RETURNING id`
    ).length > 0
  );
}
export async function deleteLink(id: string) {
  return (
    (await getDatabase()`DELETE FROM smartlinks WHERE id=${id}::uuid RETURNING id`)
      .length > 0
  );
}
export async function linkOptions() {
  return (await getDatabase()`SELECT id,name FROM smartlinks ORDER BY name,id`) as Pick<
    Smartlink,
    "id" | "name"
  >[];
}

export async function listLinks() {
  return (await getDatabase()`SELECT s.*, count(c.id)::int AS records,
    count(c.id) FILTER(WHERE c.clicked_at >= now()-interval '7 days')::int AS week,
    count(c.id) FILTER (WHERE c.consent_status='accepted')::int AS consented,
    count(c.id) FILTER (WHERE c.consent_status='declined')::int AS declined,
    count(c.id) FILTER (WHERE c.consent_status='server_only')::int AS "serverOnly",
    count(DISTINCT coalesce(c.visitor_cookie_hash,c.fingerprint_hash))::int AS devices, count(c.fingerprint_hash)::int AS fingerprinted,
    count(c.id) FILTER (WHERE c.duplicate_device)::int AS duplicates,
    count(c.trust_score)::int AS scored, round(avg(c.trust_score),1)::float8 AS mean_trust,
    max(c.clicked_at) AS latest FROM smartlinks s LEFT JOIN smartlink_clicks c ON c.smartlink_id=s.id AND c.expires_at>now()
    GROUP BY s.id ORDER BY s.created_at DESC,s.id`) as ManagedLink[];
}
export async function activeLink(
  slug: string,
  source?: "admin_created" | "public_shortener",
) {
  if (!validSlug(slug)) return null;
  const rows = await getDatabase().query(
    `SELECT s.id,s.link_revision,s.destination_url,
      CASE WHEN s.source='public_shortener' THEN s.destination_url ELSE s.fallback_url END AS fallback_url,
      s.source,s.slug,s.is_custom_alias,c.notice_extra,c.retention_days,c.collection_enabled,c.revision
     FROM smartlinks s LEFT JOIN smartlink_settings c ON c.singleton
     WHERE s.canonical_slug=lower($1) AND s.status='active'
       AND ($2::text IS NULL OR s.source=$2)`,
    [slug, source ?? null],
  );
  const row = rows[0] as
    | (Pick<
        Smartlink,
        | "id"
        | "link_revision"
        | "destination_url"
        | "fallback_url"
        | "source"
        | "slug"
        | "is_custom_alias"
      > &
        Settings)
    | undefined;
  const destination = row && destinationUrl(row.destination_url);
  const fallback = row && destinationUrl(row.fallback_url ?? row.destination_url);
  return row && destination && fallback
    ? { ...row, destination_url: destination, fallback_url: fallback }
    : null;
}
export async function getSettings() {
  const rows =
    await getDatabase()`SELECT notice_extra,retention_days,collection_enabled,revision FROM smartlink_settings WHERE singleton`;
  if (!rows[0]) throw new Error("Missing collection settings.");
  return rows[0] as Settings;
}
export async function updateSettings(
  data: NonNullable<ReturnType<typeof settingsInput>>,
) {
  const sql = getDatabase();
  await sql.transaction([
    sql`UPDATE smartlink_settings SET notice_extra=${data.notice_extra},retention_days=${data.retention_days},collection_enabled=${data.collection_enabled},revision=revision+1 WHERE singleton`,
    sql`UPDATE smartlink_security_counts SET expires_at=least(expires_at, (bucket_day::timestamp AT TIME ZONE 'UTC') + make_interval(days=>${data.retention_days}::int))`,
    sql`UPDATE smartlink_clicks SET expires_at=clicked_at + make_interval(days=>${data.retention_days}::int) WHERE expires_at>clicked_at + make_interval(days=>${data.retention_days}::int)`,
    sql`UPDATE smartlink_abuse_reports SET expires_at=created_at + make_interval(days=>${data.retention_days}::int) WHERE expires_at>created_at + make_interval(days=>${data.retention_days}::int)`,
  ]);
}

export async function publicAliasAvailable(alias: string): Promise<boolean> {
  if (!isValidCustomAlias(alias) || isReservedRoute(alias)) return false;
  const rows = await getDatabase().query(
    "SELECT NOT EXISTS (SELECT 1 FROM smartlinks WHERE canonical_slug=lower($1)) AS available",
    [alias],
  );
  return rows[0]?.available === true;
}

export async function createPublicShortLink(
  urlValue: unknown,
  aliasValue?: unknown,
): Promise<{ slug: string; internalNumber: number } | null> {
  const url = publicDestinationUrl(urlValue);
  if (!url) throw new Error("Enter a valid public HTTP or HTTPS destination.");
  const custom = typeof aliasValue === "string" && aliasValue.length > 0;
  if (custom) {
    const alias = aliasValue as string;
    if (!isValidCustomAlias(alias) || isReservedRoute(alias))
      throw new Error(
        "Choose an alias with 4–7 letters or numbers. Reserved paths cannot be used.",
      );
  }

  const sql = getDatabase();
  const attempts = custom ? 1 : 20;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const slug = custom ? (aliasValue as string) : generateAutomaticSlug();
    if (!custom && !isValidAutomaticSlug(slug)) continue;
    const rows = await sql.query(
      `WITH allocation AS (
        SELECT nextval('smartlink_public_link_number_seq') AS number
      )
      INSERT INTO smartlinks(
        name,slug,destination_url,fallback_url,status,source,internal_number,is_custom_alias
      )
      SELECT 'Link ' || number::text,$1,$2,$2,'active','public_shortener',number,$3
      FROM allocation
      ON CONFLICT DO NOTHING
      RETURNING slug,internal_number`,
      [slug, url, custom],
    );
    if (rows[0])
      return {
        slug: rows[0].slug as string,
        internalNumber: Number(rows[0].internal_number),
      };
    if (custom) return null;
  }
  throw new Error("Could not allocate an available short URL. Try again.");
}

export async function createAbuseReport(
  slug: string,
  reason: "spam" | "malware" | "phishing" | "impersonation" | "other",
  details: string,
  reporterIpHash: string | null,
): Promise<boolean> {
  const rows = await getDatabase().query(
    `INSERT INTO smartlink_abuse_reports(
       smartlink_id,slug_snapshot,reason,details,reporter_ip_hash,expires_at
     )
     SELECT id,slug,$2,$3,$4,now()+make_interval(days=>settings.retention_days)
     FROM smartlinks CROSS JOIN smartlink_settings settings
     WHERE canonical_slug=lower($1) AND status='active' AND settings.singleton
       AND source='public_shortener'
     RETURNING id`,
    [slug, reason, details, reporterIpHash],
  );
  return rows.length > 0;
}

export async function listAbuseReports() {
  return (await getDatabase().query(
    `SELECT r.id,r.slug_snapshot,r.reason,r.details,r.status,r.created_at,
       s.id AS smartlink_id,s.name AS smartlink_name,s.status AS link_status
     FROM smartlink_abuse_reports r
     JOIN smartlinks s ON s.id=r.smartlink_id
     WHERE r.expires_at>now()
     ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END,r.created_at DESC
     LIMIT 500`,
  )) as {
    id: string;
    slug_snapshot: string;
    reason: string;
    details: string;
    status: "pending" | "reviewed" | "dismissed";
    created_at: Date;
    smartlink_id: string;
    smartlink_name: string;
    link_status: "active" | "inactive";
  }[];
}

export async function updateAbuseReport(
  id: string,
  action: "review" | "dismiss" | "disable",
  actorEmail: string,
): Promise<boolean> {
  const status = action === "dismiss" ? "dismissed" : "reviewed";
  const auditAction =
    action === "dismiss"
      ? "abuse_report_dismissed"
      : action === "disable"
        ? "smartlink_disabled_for_abuse"
        : "abuse_report_reviewed";
  const rows = await getDatabase().query(
    `WITH changed AS (
       UPDATE smartlink_abuse_reports
       SET status=$2,reviewed_at=now(),reviewed_by=$3
       WHERE id=$1::uuid AND expires_at>now()
       RETURNING id,smartlink_id
     ), disabled AS (
       UPDATE smartlinks SET status='inactive',link_revision=link_revision+1,updated_at=now()
       WHERE id=(SELECT smartlink_id FROM changed) AND $4::text='disable'
       RETURNING id
     ), audited AS (
       INSERT INTO admin_audit_events(actor_email,action,target_abuse_report_id)
       SELECT $3,$5,id FROM changed RETURNING id
     )
     SELECT changed.id FROM changed`,
    [id, status, actorEmail, action, auditAction],
  );
  return rows.length > 0;
}

export async function publicSlugCapacity(): Promise<number> {
  const rows = await getDatabase().query(
    `SELECT greatest(0,$1::int-count(*)::int) AS remaining
     FROM smartlinks
     WHERE length(slug)=4
       AND slug ~ '^[34679CdfHjKmnPrUvWxY]{4}$'
       AND slug ~ '[A-Z]' AND slug ~ '[a-z]' AND slug ~ '[0-9]'`,
    [PUBLIC_AUTO_SLUG_CAPACITY],
  );
  return Number(rows[0]?.remaining ?? 0);
}
