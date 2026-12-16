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
  revision_number: number;
  created_at: Date;
  updated_at: Date;
  source: "admin_created" | "public_shortener";
  internal_number: number | null;
  is_custom_alias: boolean;
  expires_at: Date | null;
  expires_timezone: string;
  expiration_message: string;
  expired_destination: string | null;
  scheduled_start_at: Date | null;
  scheduled_end_at: Date | null;
  scheduled_timezone: string;
  max_visits: number | null;
  max_completed_visits: number | null;
  notice_openings: number;
  completed_visits: number;
  cancelled_visits: number;
  usage_limit_destination: string | null;
  usage_limit_message: string;
  password_hash: string | null;
  single_use: boolean;
  redeemed_at: Date | null;
  expired_at: Date | null;
  archived_at: Date | null;
  deleted_at: Date | null;
  is_favorite: boolean;
  is_pinned: boolean;
  folder_id: string | null;
  folder_name?: string | null;
  tags?: string[];
  private_notes: string;
  lifecycle_status?: string;
  revisions?: Array<Record<string, unknown>>;
  lifecycle_events?: Array<Record<string, unknown>>;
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
      ...(creating ? ["slug"] : ["reason"]),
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
    (value.reason !== undefined && (typeof value.reason !== "string" || value.reason.length > 500 || /[\p{Cc}\p{Cs}]/u.test(value.reason))) ||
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
    reason: typeof value.reason === "string" ? value.reason.trim() : "",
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
    const rows = await sql.query(
      `WITH created AS (
         INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status)
         VALUES ($1::varchar(120),$2::varchar(32),$3::text,$4::text,$5::text) ON CONFLICT DO NOTHING RETURNING id,slug
       ), qr_design AS (
         INSERT INTO smartlink_qr_designs(smartlink_id)
         SELECT id FROM created ON CONFLICT(smartlink_id) DO NOTHING
         RETURNING smartlink_id
       ), qr_created AS (
         INSERT INTO smartlink_qr_events(smartlink_id,event_type)
         SELECT smartlink_id,'created' FROM qr_design RETURNING id
       )
       SELECT id,slug FROM created`,
      [v.name, v.slug ?? randomBytes(12).toString("base64url"), v.url, v.fallback ?? v.url, v.status],
    );
    if (rows.length) return rows[0] as { id: string; slug: string };
    if (v.slug) return null;
  }
  throw new Error("Could not allocate a unique link.");
}
export async function updateLink(id: string, v: LinkInput, actorEmail = "system") {
  const sql = getDatabase();
  const existing = await sql`SELECT source FROM smartlinks WHERE id=${id}::uuid AND deleted_at IS NULL`;
  if (!existing.length) return false;
  if (existing[0].source === "public_shortener" && !publicDestinationUrl(v.url))
    throw new Error("Public short URLs require a valid public HTTP or HTTPS destination.");
  const rows = await sql.query(
    `WITH current AS MATERIALIZED (
       SELECT id,destination_url,revision_number,source
       FROM smartlinks WHERE id=$1::uuid AND deleted_at IS NULL FOR UPDATE
     ), updated AS (
       UPDATE smartlinks s SET
         name=$2::varchar(120),
         destination_url=$3::text,
         fallback_url=CASE WHEN s.source='public_shortener' THEN $3::text
           ELSE coalesce($4::text,s.fallback_url) END,
         status=$5::text,
         link_revision=s.link_revision+1,
         revision_number=s.revision_number+CASE WHEN s.destination_url<>$3::text THEN 1 ELSE 0 END,
         updated_at=now()
       FROM current c WHERE s.id=c.id
       RETURNING s.id,s.destination_url,s.revision_number
     ), history AS (
       INSERT INTO smartlink_destination_revisions(
         smartlink_id,revision_number,previous_destination,new_destination,actor_email,reason
       )
       SELECT c.id,u.revision_number,c.destination_url,u.destination_url,$6::text,$7::varchar(500)
       FROM current c JOIN updated u ON u.id=c.id
       WHERE c.destination_url<>u.destination_url
       RETURNING id
     ), audit AS (
       INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
       SELECT id,$6::text,'updated',jsonb_build_object('status',$5::text,'destination_changed',
         (SELECT destination_url FROM current)<>(SELECT destination_url FROM updated))
       FROM updated RETURNING id
     )
     SELECT id FROM updated`,
    [id, v.name, v.url, v.fallback ?? null, v.status, actorEmail, v.reason || "Destination updated"],
  );
  if (!rows.length) return false;
  return true;
}
export async function deleteLink(id: string, actorEmail = "system") {
  const rows = await getDatabase().query(
    `WITH removed AS (
       DELETE FROM smartlinks WHERE id=$1::uuid RETURNING id
     ), audit AS (
       INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
       SELECT NULL,$2::text,'permanently_deleted',jsonb_build_object('deleted_smartlink_id',id,'confirmed_api_delete',true)
       FROM removed RETURNING id
     ) SELECT id FROM removed`,
    [id, actorEmail],
  );
  return rows.length > 0;
}
export async function linkOptions() {
  return (await getDatabase()`SELECT id,name FROM smartlinks WHERE deleted_at IS NULL AND archived_at IS NULL ORDER BY name,id`) as Pick<
    Smartlink,
    "id" | "name"
  >[];
}
export type LinkView = "active" | "archived" | "recycle";
export async function listLinks(view: LinkView = "active") {
  const predicate = view === "recycle"
    ? "s.deleted_at IS NOT NULL"
    : view === "archived"
      ? "s.archived_at IS NOT NULL AND s.deleted_at IS NULL"
      : "s.archived_at IS NULL AND s.deleted_at IS NULL";
  return (await getDatabase().query(
    `SELECT s.*, count(c.id)::int AS records,
      count(c.id) FILTER(WHERE c.clicked_at >= now()-interval '7 days')::int AS week,
      count(c.id) FILTER (WHERE c.consent_status='accepted')::int AS consented,
      count(c.id) FILTER (WHERE c.consent_status='declined')::int AS declined,
      count(c.id) FILTER (WHERE c.consent_status='server_only')::int AS "serverOnly",
      count(DISTINCT coalesce(c.visitor_cookie_hash,c.fingerprint_hash))::int AS devices,
      count(c.fingerprint_hash)::int AS fingerprinted,
      count(c.id) FILTER (WHERE c.duplicate_device)::int AS duplicates,
      count(c.trust_score)::int AS scored, round(avg(c.trust_score),1)::float8 AS mean_trust,
      max(c.clicked_at) AS latest,
      f.name AS folder_name,
      coalesce((SELECT jsonb_agg(t.name ORDER BY t.name) FROM smartlink_tag_assignments a
        JOIN smartlink_tags t ON t.id=a.tag_id WHERE a.smartlink_id=s.id),'[]'::jsonb) AS tags,
      CASE WHEN s.deleted_at IS NOT NULL THEN 'recycled' WHEN s.archived_at IS NOT NULL THEN 'archived'
        WHEN (s.expires_at IS NOT NULL AND s.expires_at<=now()) OR (s.scheduled_end_at IS NOT NULL AND s.scheduled_end_at<=now()) THEN 'expired'
        WHEN s.scheduled_start_at IS NOT NULL AND s.scheduled_start_at>now() THEN 'scheduled'
        WHEN s.single_use=true AND s.redeemed_at IS NOT NULL THEN 'used'
        WHEN (s.max_visits IS NOT NULL AND s.notice_openings>=s.max_visits) OR (s.max_completed_visits IS NOT NULL AND s.completed_visits>=s.max_completed_visits) THEN 'limited'
        ELSE s.status END AS lifecycle_status,
      coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'revision_number',r.revision_number,
        'previous_destination',r.previous_destination,'new_destination',r.new_destination,'actor_email',r.actor_email,
        'reason',r.reason,'created_at',r.created_at) ORDER BY r.revision_number DESC)
        FROM (SELECT * FROM smartlink_destination_revisions WHERE smartlink_id=s.id ORDER BY revision_number DESC LIMIT 10) r),'[]'::jsonb) AS revisions,
      coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'action',e.action,'detail',e.detail,
        'actor_email',e.actor_email,'created_at',e.created_at) ORDER BY e.created_at DESC)
        FROM (SELECT * FROM smartlink_lifecycle_events WHERE smartlink_id=s.id ORDER BY created_at DESC LIMIT 10) e),'[]'::jsonb) AS lifecycle_events
     FROM smartlinks s LEFT JOIN smartlink_clicks c ON c.smartlink_id=s.id AND c.expires_at>now()
     LEFT JOIN smartlink_folders f ON f.id=s.folder_id
     WHERE ${predicate}
     GROUP BY s.id,f.name ORDER BY s.is_pinned DESC,s.is_favorite DESC,s.created_at DESC,s.id LIMIT 500`,
  )) as ManagedLink[];
}
export type ActiveLinkRow = Record<string, unknown> & Settings & {
  id: string;
  link_revision: number;
  destination_url: string;
  fallback_url: string;
  source: "admin_created" | "public_shortener";
  slug: string;
  collection_enabled: boolean;
};
export type OpeningResolution =
  | { kind: "ready"; link: ActiveLinkRow }
  | { kind: "password_required"; linkId: string; linkRevision: number }
  | { kind: "expired"; message: string; destination: string | null }
  | { kind: "scheduled"; startsAt: Date; timezone: string }
  | { kind: "limited"; message: string; destination: string | null }
  | { kind: "used" }
  | { kind: "unavailable" };
export async function activeLinkExists(
  slug: string,
  source?: "admin_created" | "public_shortener",
): Promise<boolean> {
  if (!validSlug(slug)) return false;
  const rows = await getDatabase().query(
    `SELECT EXISTS (
       SELECT 1 FROM smartlinks
       WHERE canonical_slug=lower($1::text)
         AND status='active' AND archived_at IS NULL AND deleted_at IS NULL
         AND security_status NOT IN ('quarantined','blocked')
         AND ($2::text IS NULL OR source=$2::text)
     ) AS available`,
    [slug, source ?? null],
  );
  return rows[0]?.available === true;
}

async function activeLinkRow(slug: string, source?: "admin_created" | "public_shortener"): Promise<ActiveLinkRow | null> {
  if (!validSlug(slug)) return null;
  const rows = await getDatabase().query(
    `SELECT s.id,s.link_revision,s.destination_url,
      CASE WHEN s.source='public_shortener' THEN s.destination_url ELSE s.fallback_url END AS fallback_url,
      s.source,s.slug,s.is_custom_alias,s.password_hash,s.expires_at,s.expiration_message,s.expired_destination,
      s.security_status,s.security_reason,s.security_checked_at,
      s.scheduled_start_at,s.scheduled_end_at,s.scheduled_timezone,s.expires_timezone,s.max_visits,s.max_completed_visits,s.notice_openings,
      s.completed_visits,s.cancelled_visits,s.single_use,s.redeemed_at,s.usage_limit_destination,s.usage_limit_message,
      c.notice_extra,c.retention_days,c.collection_enabled,c.revision
     FROM smartlinks s LEFT JOIN smartlink_settings c ON c.singleton
     WHERE s.canonical_slug=lower($1::text) AND s.status='active' AND s.archived_at IS NULL AND s.deleted_at IS NULL
       AND s.security_status NOT IN ('quarantined','blocked')
       AND ($2::text IS NULL OR s.source=$2::text)`,
    [slug, source ?? null],
  );
  const row = rows[0] as ActiveLinkRow | undefined;
  if (!row) return null;
  const destination = destinationUrl(row.destination_url);
  const fallback = destinationUrl(row.fallback_url ?? row.destination_url);
  if (!destination || !fallback) return null;
  return { ...row, destination_url: destination, fallback_url: fallback };
}
async function recordLinkExpiration(id: string) {
  await getDatabase().query(
    `WITH marked AS (
       UPDATE smartlinks SET expired_at=coalesce(expired_at,clock_timestamp())
       WHERE id=$1::uuid AND expired_at IS NULL RETURNING id
     ), event AS (
       INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
       SELECT id,'system','expired',jsonb_build_object('detected_at',clock_timestamp()) FROM marked
       RETURNING id
     ) SELECT id FROM marked`, [id],
  );
}

export async function resolveActiveLink(
  slug: string,
  source?: "admin_created" | "public_shortener",
  passwordAuthorized = false,
): Promise<OpeningResolution> {
  const row = await activeLinkRow(slug, source);
  if (!row) return { kind: "unavailable" };
  if (row.password_hash && !passwordAuthorized)
    return { kind: "password_required", linkId: row.id, linkRevision: row.link_revision };
  const now = Date.now();
  const expires = row.expires_at ? new Date(String(row.expires_at)).getTime() : null;
  const scheduleEnd = row.scheduled_end_at ? new Date(String(row.scheduled_end_at)).getTime() : null;
  const scheduleStart = row.scheduled_start_at ? new Date(String(row.scheduled_start_at)).getTime() : null;
  if ((expires !== null && expires <= now) || (scheduleEnd !== null && scheduleEnd <= now)) {
    await recordLinkExpiration(row.id);
    return {
      kind: "expired",
      message: String(row.expiration_message ?? "This link has expired."),
      destination: destinationUrl(row.expired_destination),
    };
  }
  if (scheduleStart !== null && scheduleStart > now)
    return { kind: "scheduled", startsAt: new Date(scheduleStart), timezone: String(row.scheduled_timezone || "UTC") };
  if (row.single_use === true && row.redeemed_at)
    return { kind: "used" };
  const capped = (row.max_visits !== null && Number(row.notice_openings) >= Number(row.max_visits)) ||
    (row.max_completed_visits !== null && Number(row.completed_visits) >= Number(row.max_completed_visits));
  if (capped)
    return {
      kind: "limited",
      message: String(row.usage_limit_message ?? "This link has reached its usage limit."),
      destination: destinationUrl(row.usage_limit_destination),
    };
  if (row.collection_enabled !== true)
    return { kind: "ready", link: row };
  const changed = await getDatabase().query(
    `UPDATE smartlinks SET notice_openings=notice_openings+1,updated_at=updated_at
     WHERE id=$1::uuid AND link_revision=$2::integer AND status='active' AND archived_at IS NULL AND deleted_at IS NULL
       AND security_status NOT IN ('quarantined','blocked')
       AND (expires_at IS NULL OR expires_at>clock_timestamp())
       AND (scheduled_start_at IS NULL OR scheduled_start_at<=clock_timestamp())
       AND (scheduled_end_at IS NULL OR scheduled_end_at>clock_timestamp())
       AND (single_use=false OR redeemed_at IS NULL)
       AND (max_visits IS NULL OR notice_openings<max_visits)
       AND (max_completed_visits IS NULL OR completed_visits<max_completed_visits)
       AND EXISTS (SELECT 1 FROM smartlink_settings WHERE singleton AND collection_enabled AND revision=$3::integer)
     RETURNING id`,
    [row.id, row.link_revision, row.revision],
  );
  if (!changed.length) {
    const latest = await activeLinkRow(slug, source);
    if (!latest) return { kind: "unavailable" };
    const latestExpires = latest.expires_at ? new Date(String(latest.expires_at)).getTime() : null;
    const latestScheduleEnd = latest.scheduled_end_at ? new Date(String(latest.scheduled_end_at)).getTime() : null;
    if ((latestExpires !== null && latestExpires <= Date.now()) || (latestScheduleEnd !== null && latestScheduleEnd <= Date.now())) {
      await recordLinkExpiration(latest.id);
      return { kind: "expired", message: String(latest.expiration_message ?? "This link has expired."), destination: destinationUrl(latest.expired_destination) };
    }
    if (latest.scheduled_start_at && new Date(String(latest.scheduled_start_at)).getTime() > Date.now())
      return { kind: "scheduled", startsAt: new Date(String(latest.scheduled_start_at)), timezone: String(latest.scheduled_timezone || "UTC") };
    if (latest.single_use === true && latest.redeemed_at) return { kind: "used" };
    if ((latest.max_visits !== null && Number(latest.notice_openings) >= Number(latest.max_visits)) ||
      (latest.max_completed_visits !== null && Number(latest.completed_visits) >= Number(latest.max_completed_visits)))
      return { kind: "limited", message: String(latest.usage_limit_message ?? "This link has reached its usage limit."), destination: destinationUrl(latest.usage_limit_destination) };
    if (latest.collection_enabled !== true) return { kind: "ready", link: latest };
    return { kind: "unavailable" };
  }
  const settings = await getDatabase()`SELECT notice_extra,retention_days,collection_enabled,revision FROM smartlink_settings WHERE singleton`;
  const current = settings[0] as Settings | undefined;
  if (!current) return { kind: "unavailable" };
  return { kind: "ready", link: { ...row, ...current } as ActiveLinkRow };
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
    "SELECT NOT EXISTS (SELECT 1 FROM smartlinks WHERE canonical_slug=lower($1::text)) AS available",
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
      ), inserted AS (
        INSERT INTO smartlinks(
          name,slug,destination_url,fallback_url,status,source,internal_number,is_custom_alias
        )
        SELECT 'Link ' || number::text,$1::varchar(32),$2::text,$2::text,'active','public_shortener',number,$3::boolean
        FROM allocation
        ON CONFLICT DO NOTHING
        RETURNING id,slug,internal_number
      ), qr_design AS (
        INSERT INTO smartlink_qr_designs(smartlink_id)
        SELECT id FROM inserted ON CONFLICT(smartlink_id) DO NOTHING
        RETURNING smartlink_id
      ), qr_created AS (
        INSERT INTO smartlink_qr_events(smartlink_id,event_type)
        SELECT smartlink_id,'created' FROM qr_design
        RETURNING id
      )
      SELECT slug,internal_number FROM inserted`,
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
     SELECT id,slug,$2::text,$3::varchar(500),$4::char(64),now()+make_interval(days=>settings.retention_days)
     FROM smartlinks CROSS JOIN smartlink_settings settings
     WHERE canonical_slug=lower($1::text) AND status='active' AND settings.singleton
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
  const sql = getDatabase();

  if (action === "disable") {
    // Keep the link mutation, report review, and audit event in one SQL
    // statement. The report update consumes the disabled CTE's RETURNING row,
    // so it cannot succeed unless the linked Smartlink was actually updated.
    const rows = await sql.query(
      `WITH target AS MATERIALIZED (
         SELECT r.id AS report_id,r.smartlink_id
         FROM smartlink_abuse_reports r
         JOIN smartlinks s ON s.id=r.smartlink_id
         WHERE r.id=$1::uuid AND r.expires_at>statement_timestamp()
         FOR UPDATE OF r,s
       ), disabled AS (
         UPDATE smartlinks s
         SET status='inactive',
             link_revision=CASE WHEN s.status='active' THEN s.link_revision+1 ELSE s.link_revision END,
             updated_at=statement_timestamp()
         FROM target t
         WHERE s.id=t.smartlink_id
         RETURNING s.id
       ), changed AS (
         UPDATE smartlink_abuse_reports r
         SET status='reviewed',
             reviewed_at=statement_timestamp(),
             reviewed_by=$2::text
         FROM target t
         JOIN disabled d ON d.id=t.smartlink_id
         WHERE r.id=t.report_id
         RETURNING r.id
       ), audited AS (
         INSERT INTO admin_audit_events(actor_email,action,target_abuse_report_id)
         SELECT $2::text,'smartlink_disabled_for_abuse',c.id
         FROM changed c
         RETURNING id
       )
       SELECT c.id,(SELECT count(*) FROM audited)::int AS audit_count
       FROM changed c`,
      [id, actorEmail],
    );
    const result = rows[0] as { audit_count: number } | undefined;
    return result !== undefined && Number(result.audit_count) === 1;
  }

  const status = action === "dismiss" ? "dismissed" : "reviewed";
  const auditAction =
    action === "dismiss" ? "abuse_report_dismissed" : "abuse_report_reviewed";
  const rows = await sql.query(
    `WITH changed AS (
       UPDATE smartlink_abuse_reports
       SET status=$2::text,reviewed_at=statement_timestamp(),reviewed_by=$3::text
       WHERE id=$1::uuid AND expires_at>statement_timestamp()
       RETURNING id
     ), audited AS (
       INSERT INTO admin_audit_events(actor_email,action,target_abuse_report_id)
       SELECT $3::text,$4::text,c.id FROM changed c
       RETURNING id
     )
     SELECT c.id,(SELECT count(*) FROM audited)::int AS audit_count
     FROM changed c`,
    [id, status, actorEmail, auditAction],
  );
  const result = rows[0] as { audit_count: number } | undefined;
  return result !== undefined && Number(result.audit_count) === 1;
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
