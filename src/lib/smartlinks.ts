import { headers } from "next/headers";
import "server-only";
import { randomBytes } from "node:crypto";
import { getDatabase } from "./database";
import {
  matchRedirectRule,
  redirectContextFromHeaders,
  type RedirectRule,
} from "./redirect-rules";
import { destinationUrl, isObject, onlyKeys } from "./validation";
import { generateAutomaticSlug } from "./shortener-rules";
import {
  validatePublicUniversalDestination,
  publicHttpsFallback,
} from "./universal-link-policy";
import { getSiteUrl } from "./site-url";
import { detectAppLink, getAppContentTypes } from "./app-link-detection.mjs";
import {
  inspectUniversalDestination,
  resolveExternalFallback,
} from "./universal-links";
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
  destination_type: "web" | "android_intent" | "custom_uri" | "system_uri";
  destination_scheme: string;
  target_platform: "android" | "ios" | "windows" | "macos" | "linux" | "all" | null;
  template_id: string | null;
  app_link_app: string | null;
  app_link_content_type: string | null;
  app_link_content_id: string | null;
  external_fallback_url: string | null;
  policy_version: number;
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
  conversions: number;
  conversion_rate: number;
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
  template_evidence_status: string | null;
  template_publication_status: string | null;
  template_enabled: boolean | null;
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
      "external_fallback_url",
      "template_id",
      "target_platform",
      "status",
      ...(creating ? ["slug"] : ["reason"]),
    ])
  )
    return null;
  const inspection = inspectUniversalDestination(
    value.destination_url,
    typeof value.template_id === "string" ? value.template_id : undefined,
  );
  const url = inspection?.destination;
  const fallback =
    value.fallback_url === undefined ? undefined : destinationUrl(value.fallback_url);
  const externalFallback =
    value.external_fallback_url === undefined
      ? undefined
      : value.external_fallback_url === ""
        ? null
        : publicHttpsFallback(value.external_fallback_url);
  const targetPlatform =
    value.target_platform === undefined || value.target_platform === ""
      ? undefined
      : value.target_platform;
  if (value.slug !== undefined && !validSlug(value.slug)) return null;
  if (
    typeof value.name !== "string" ||
    !value.name.trim() ||
    (value.reason !== undefined &&
      (typeof value.reason !== "string" ||
        value.reason.length > 500 ||
        /[\p{Cc}\p{Cs}]/u.test(value.reason))) ||
    value.name.length > 120 ||
    /[\p{Cc}\p{Cs}]/u.test(value.name) ||
    !url ||
    fallback === null ||
    (value.external_fallback_url !== undefined &&
      value.external_fallback_url !== "" &&
      !externalFallback) ||
    (targetPlatform !== undefined &&
      (typeof targetPlatform !== "string" ||
        !["android", "ios", "windows", "macos", "linux", "all"].includes(
          targetPlatform,
        ))) ||
    (value.template_id !== undefined &&
      (typeof value.template_id !== "string" || value.template_id.length > 120)) ||
    (value.status !== "active" && value.status !== "inactive")
  )
    return null;
  return {
    name: value.name.trim(),
    url,
    fallback,
    externalFallback,
    templateId:
      typeof value.template_id === "string" && value.template_id
        ? value.template_id
        : undefined,
    targetPlatform: targetPlatform as string | undefined,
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
  const safeDestination = destinationUrl(v.url);
  if (!safeDestination)
    throw new Error("Admin-created Smartlinks require an HTTP or HTTPS destination.");
  const sql = getDatabase();
  const detection = detectAppLink(safeDestination);
  const appMetadata = detection?.recognized ? detection : null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const rows = await sql.query(
      `WITH created AS (
         INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status,app_link_app,app_link_content_type,app_link_content_id)
         VALUES ($1::varchar(120),$2::varchar(32),$3::text,$4::text,$5::text,$6::varchar(64),$7::varchar(64),$8::varchar(256)) ON CONFLICT DO NOTHING RETURNING id,slug
       ), qr_design AS (
         INSERT INTO smartlink_qr_designs(smartlink_id)
         SELECT id FROM created ON CONFLICT(smartlink_id) DO NOTHING
         RETURNING smartlink_id
       ), qr_created AS (
         INSERT INTO smartlink_qr_events(smartlink_id,event_type)
         SELECT smartlink_id,'created' FROM qr_design RETURNING id
       )
       SELECT id,slug FROM created`,
      [
        v.name,
        v.slug ?? randomBytes(12).toString("base64url"),
        safeDestination,
        v.fallback ?? safeDestination,
        v.status,
        appMetadata?.appId ?? null,
        appMetadata?.contentTypeId ?? null,
        appMetadata?.contentId ?? null,
      ],
    );
    if (rows.length) return rows[0] as { id: string; slug: string };
    if (v.slug) return null;
  }
  throw new Error("Could not allocate a unique link.");
}
export async function updateLink(id: string, v: LinkInput, actorEmail = "system") {
  const sql = getDatabase();
  const existing = await sql`
    SELECT source,destination_url,destination_type,external_fallback_url,target_platform,policy_version,
           template_id,app_link_app,app_link_content_type,app_link_content_id
    FROM smartlinks WHERE id=${id}::uuid AND deleted_at IS NULL
  `;
  if (!existing.length) return false;
  const current = existing[0] as {
    source: string;
    destination_url: string;
    destination_type: "web" | "android_intent" | "custom_uri" | "system_uri";
    external_fallback_url: string | null;
    target_platform: string | null;
    policy_version: number | string;
    template_id: string | null;
    app_link_app: string | null;
    app_link_content_type: string | null;
    app_link_content_id: string | null;
  };

  const isPublic = current.source === "public_shortener";
  let destination: string | null = destinationUrl(v.url);
  let fallbackStore: string | undefined = v.fallback;
  let externalFallback: string | null = null;
  let destinationType = "web";
  let destinationScheme = destination
    ? new URL(destination).protocol.slice(0, -1)
    : "https";
  let targetPlatform: string | null = null;
  let templateId: string | null = null;
  let appLinkApp: string | null = null;
  let appLinkContentType: string | null = null;
  let appLinkContentId: string | null = null;
  let policyVersion = 1;

  if (isPublic) {
    const inspected = validatePublicUniversalDestination(v.url, v.templateId);
    if (!inspected)
      throw new Error(
        "Public short URLs require a supported public URL, URI or Android intent.",
      );
    destination = inspected.destination;
    destinationType = inspected.destinationType;
    destinationScheme = inspected.scheme;
    templateId = inspected.templateId;
    targetPlatform = v.targetPlatform ?? inspected.targetPlatform;
    const suppliedFallback =
      v.externalFallback === undefined
        ? (current.external_fallback_url ?? inspected.embeddedFallbackUrl)
        : (v.externalFallback ?? inspected.embeddedFallbackUrl);
    externalFallback = suppliedFallback ? publicHttpsFallback(suppliedFallback) : null;
    if (suppliedFallback && !externalFallback)
      throw new Error("Website fallback must be a valid public HTTPS URL.");
    const hasAppRoute = inspected.hasAppRoute === true;
    if (!hasAppRoute && externalFallback)
      throw new Error(
        "A separate website fallback is only used for app-opening links.",
      );
    if (hasAppRoute && !templateId && inspected.destinationType !== "web")
      throw new Error("This app link has no enabled template.");
    const appDetection =
      inspected.destinationType === "web" && inspected.hasAppRoute
        ? detectAppLink(inspected.destination)
        : null;
    if (appDetection?.recognized && appDetection.appId) {
      appLinkApp = appDetection.appId;
      const options = getAppContentTypes(appDetection.appId);
      appLinkContentType =
        current.destination_url === inspected.destination &&
        current.app_link_app === appDetection.appId &&
        current.app_link_content_type
          ? current.app_link_content_type
          : appDetection.contentTypeId;
      if (
        templateId &&
        appDetection.contentTypeId === "unknown" &&
        appLinkContentType === "unknown"
      ) {
        appLinkContentType =
          options.find((item) => item.templateId === templateId)?.id ?? "unknown";
      }
      appLinkContentId =
        current.destination_url === inspected.destination &&
        current.app_link_app === appDetection.appId
          ? current.app_link_content_id
          : appDetection.contentId;
    }
    if (hasAppRoute && templateId) {
      const templateRows = await sql.query(
        `SELECT policy_version FROM smartlink_link_templates
         WHERE template_id=$1::varchar(120) AND enabled=true AND publication_status='enabled'`,
        [templateId],
      );
      policyVersion = Number(
        templateRows[0]?.policy_version ?? current.policy_version ?? 1,
      );
    }
    if (
      targetPlatform !== null &&
      targetPlatform !== undefined &&
      !["android", "ios", "windows", "macos", "linux", "all"].includes(targetPlatform)
    )
      throw new Error("Choose a supported target platform.");
    fallbackStore = hasAppRoute
      ? resolveExternalFallback(
          inspected.destination,
          inspected.destinationType,
          externalFallback,
          null,
          getSiteUrl().href,
        )
      : inspected.destination;
  } else if (!destination) {
    throw new Error("Admin-created Smartlinks require an HTTP or HTTPS destination.");
  } else {
    const appDetection = detectAppLink(destination);
    if (appDetection?.recognized) {
      appLinkApp = appDetection.appId;
      appLinkContentType = appDetection.contentTypeId;
      appLinkContentId = appDetection.contentId;
    }
  }

  const rows = await sql.query(
    `WITH current AS MATERIALIZED (
       SELECT id,destination_url,revision_number,source
       FROM smartlinks WHERE id=$1::uuid AND deleted_at IS NULL FOR UPDATE
     ), updated AS (
       UPDATE smartlinks s SET
         name=$2::varchar(120),
         destination_url=$3::text,
         fallback_url=CASE WHEN s.source='public_shortener' THEN $4::text
           ELSE coalesce($5::text,s.fallback_url) END,
         external_fallback_url=CASE WHEN s.source='public_shortener' THEN $6::text ELSE NULL END,
         destination_type=CASE WHEN s.source='public_shortener' THEN $7::text ELSE 'web' END,
         destination_scheme=CASE WHEN s.source='public_shortener' THEN $8::varchar(32) ELSE $9::varchar(32) END,
         target_platform=CASE WHEN s.source='public_shortener' THEN $10::text ELSE NULL END,
         template_id=CASE WHEN s.source='public_shortener' THEN $11::varchar(120) ELSE NULL END,
         policy_version=CASE WHEN s.source='public_shortener' THEN $12::integer ELSE 1 END,
         app_link_app=$13::varchar(64),
         app_link_content_type=$14::varchar(64),
         app_link_content_id=$15::varchar(256),
         status=$16::text,
         link_revision=s.link_revision+1,
         revision_number=s.revision_number+CASE WHEN s.destination_url<>$3::text THEN 1 ELSE 0 END,
         updated_at=now()
       FROM current c WHERE s.id=c.id
       RETURNING s.id,s.destination_url,s.revision_number
     ), history AS (
       INSERT INTO smartlink_destination_revisions(
         smartlink_id,revision_number,previous_destination,new_destination,actor_email,reason
       )
       SELECT c.id,u.revision_number,c.destination_url,u.destination_url,$17::text,$18::varchar(500)
       FROM current c JOIN updated u ON u.id=c.id
       WHERE c.destination_url<>u.destination_url
       RETURNING id
     ), audit AS (
       INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
       SELECT id,$17::text,'updated',jsonb_build_object('status',$16::text,'destination_changed',
         (SELECT destination_url FROM current)<>(SELECT destination_url FROM updated))
       FROM updated RETURNING id
     )
     SELECT id FROM updated`,
    [
      id,
      v.name,
      destination,
      fallbackStore ?? destination,
      v.fallback ?? null,
      externalFallback,
      destinationType,
      destinationScheme,
      destinationScheme,
      targetPlatform,
      templateId,
      policyVersion,
      appLinkApp,
      appLinkContentType,
      appLinkContentId,
      v.status,
      actorEmail,
      v.reason || "Destination updated",
    ],
  );
  return rows.length > 0;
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
export type SmartlinkFilters = {
  query?: string;
  destinationType?: string;
  scheme?: string;
  platform?: string;
  templateId?: string;
  evidenceStatus?: string;
  status?: string;
};

export async function listLinks(
  view: LinkView = "active",
  filters: SmartlinkFilters = {},
) {
  const predicate =
    view === "recycle"
      ? "s.deleted_at IS NOT NULL"
      : view === "archived"
        ? "s.archived_at IS NOT NULL AND s.deleted_at IS NULL"
        : "s.archived_at IS NULL AND s.deleted_at IS NULL";
  const conditions = [predicate];
  const values: string[] = [];
  const add = (column: string, value: string | undefined) => {
    if (!value) return;
    values.push(value);
    conditions.push(`${column}=$${values.length}::text`);
  };
  const query = filters.query?.trim().slice(0, 120);
  if (query) {
    values.push(`%${query}%`);
    const param = `$${values.length}::text`;
    conditions.push(
      `(s.name ILIKE ${param} OR s.slug ILIKE ${param} OR s.destination_url ILIKE ${param} OR coalesce(s.template_id,'') ILIKE ${param})`,
    );
  }
  if (
    filters.destinationType &&
    ["web", "android_intent", "custom_uri", "system_uri"].includes(
      filters.destinationType,
    )
  )
    add("s.destination_type", filters.destinationType);
  if (filters.scheme && /^[a-z][a-z0-9+.-]{0,31}$/.test(filters.scheme))
    add("s.destination_scheme", filters.scheme);
  if (
    filters.platform &&
    ["android", "ios", "windows", "macos", "linux", "all"].includes(filters.platform)
  )
    add("s.target_platform", filters.platform);
  if (filters.templateId && filters.templateId.length <= 120)
    add("s.template_id", filters.templateId);
  if (
    filters.evidenceStatus &&
    [
      "documented",
      "candidate",
      "verified_device",
      "native_only",
      "deprecated",
    ].includes(filters.evidenceStatus)
  )
    add("t.evidence_status", filters.evidenceStatus);
  if (filters.status && ["active", "inactive"].includes(filters.status))
    add("s.status", filters.status);

  return (await getDatabase().query(
    `SELECT s.*, count(DISTINCT c.id)::int AS records,
      (SELECT count(*)::int FROM smartlink_conversions cv WHERE cv.link_id=s.id) AS conversions,
      CASE WHEN count(DISTINCT c.id)=0 THEN 0 ELSE
        round(100.0*(SELECT count(*) FROM smartlink_conversions cv WHERE cv.link_id=s.id)/count(DISTINCT c.id),2)::float8 END AS conversion_rate,
      count(DISTINCT c.id) FILTER(WHERE c.clicked_at >= now()-interval '7 days')::int AS week,
      count(c.id) FILTER (WHERE c.consent_status='accepted')::int AS consented,
      count(c.id) FILTER (WHERE c.consent_status='declined')::int AS declined,
      count(c.id) FILTER (WHERE c.consent_status='server_only')::int AS "serverOnly",
      count(DISTINCT coalesce(c.visitor_cookie_hash,c.fingerprint_hash))::int AS devices,
      count(c.fingerprint_hash)::int AS fingerprinted,
      count(c.id) FILTER (WHERE c.duplicate_device)::int AS duplicates,
      count(c.trust_score)::int AS scored, round(avg(c.trust_score),1)::float8 AS mean_trust,
      t.evidence_status AS template_evidence_status,
      t.publication_status AS template_publication_status,
      t.enabled AS template_enabled,
      max(c.clicked_at) AS latest,
      f.name AS folder_name,
      coalesce((SELECT jsonb_agg(tg.name ORDER BY tg.name) FROM smartlink_tag_assignments a
        JOIN smartlink_tags tg ON tg.id=a.tag_id WHERE a.smartlink_id=s.id),'[]'::jsonb) AS tags,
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
     FROM smartlinks s
     LEFT JOIN smartlink_clicks c ON c.smartlink_id=s.id AND c.expires_at>now()
     LEFT JOIN smartlink_folders f ON f.id=s.folder_id
     LEFT JOIN smartlink_link_templates t ON t.template_id=CASE
       WHEN s.template_id='whatsapp-in-app-browser' THEN 'whatsapp-share-link'
       ELSE s.template_id END
     WHERE ${conditions.join(" AND ")}
     GROUP BY s.id,f.name,t.evidence_status,t.publication_status,t.enabled
     ORDER BY s.is_pinned DESC,s.is_favorite DESC,s.created_at DESC,s.id
     LIMIT 500`,
    values,
  )) as ManagedLink[];
}
export type ActiveLinkRow = Record<string, unknown> &
  Settings & {
    id: string;
    link_revision: number;
    destination_url: string;
    fallback_url: string;
    external_fallback_url: string | null;
    destination_type: "web" | "android_intent" | "custom_uri" | "system_uri";
    destination_scheme: string;
    target_platform: "android" | "ios" | "windows" | "macos" | "linux" | "all" | null;
    template_id: string | null;
    app_link_app: string | null;
    app_link_content_type: string | null;
    app_link_content_id: string | null;
    policy_version: number;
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
         AND (template_id IS NULL OR EXISTS (
           SELECT 1 FROM smartlink_link_templates t
           WHERE t.template_id=smartlinks.template_id AND t.enabled=true
             AND t.publication_status='enabled' AND t.policy_version=smartlinks.policy_version
         ))
     ) AS available`,
    [slug, source ?? null],
  );
  return rows[0]?.available === true;
}

async function activeLinkRow(
  slug: string,
  source?: "admin_created" | "public_shortener",
): Promise<ActiveLinkRow | null> {
  if (!validSlug(slug)) return null;
  const rows = await getDatabase().query(
    `SELECT s.id,s.link_revision,s.destination_url,s.fallback_url,
      s.external_fallback_url,s.destination_type,s.destination_scheme,s.target_platform,s.template_id,s.policy_version,
      s.app_link_app,s.app_link_content_type,s.app_link_content_id,
      s.source,s.slug,s.is_custom_alias,s.password_hash,s.expires_at,s.expiration_message,s.expired_destination,
      s.security_status,s.security_reason,s.security_checked_at,
      s.scheduled_start_at,s.scheduled_end_at,s.scheduled_timezone,s.expires_timezone,s.max_visits,s.max_completed_visits,s.notice_openings,
      s.completed_visits,s.cancelled_visits,s.single_use,s.redeemed_at,s.usage_limit_destination,s.usage_limit_message,
      c.notice_extra,c.retention_days,c.collection_enabled,c.revision
     FROM smartlinks s LEFT JOIN smartlink_settings c ON c.singleton
     WHERE s.canonical_slug=lower($1::text) AND s.status='active' AND s.archived_at IS NULL AND s.deleted_at IS NULL
       AND s.security_status NOT IN ('quarantined','blocked')
       AND ($2::text IS NULL OR s.source=$2::text)
       AND (s.template_id IS NULL OR EXISTS (
         SELECT 1 FROM smartlink_link_templates t
         WHERE t.template_id=s.template_id AND t.enabled=true
           AND t.publication_status='enabled' AND t.policy_version=s.policy_version
       ))`,
    [slug, source ?? null],
  );
  const row = rows[0] as ActiveLinkRow | undefined;
  if (!row) return null;
  const destination =
    row.source === "public_shortener"
      ? validatePublicUniversalDestination(row.destination_url, row.template_id)
          ?.destination
      : destinationUrl(row.destination_url);
  const fallback = destinationUrl(row.fallback_url);
  const externalFallback = row.external_fallback_url
    ? publicHttpsFallback(row.external_fallback_url)
    : null;
  if (!destination || !fallback || (row.external_fallback_url && !externalFallback))
    return null;
  return {
    ...row,
    destination_url: destination,
    fallback_url: fallback,
    external_fallback_url: externalFallback,
  };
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
     ) SELECT id FROM marked`,
    [id],
  );
}

export async function resolveActiveLink(
  slug: string,
  source?: "admin_created" | "public_shortener",
  passwordAuthorized = false,
  countNotice = false,
  allowCompleted = false,
): Promise<OpeningResolution> {
  const row = await activeLinkRow(slug, source);
  if (!row) return { kind: "unavailable" };
  // Resolve ordered destination rules before rendering the notice so the visitor
  // sees the real final destination domain before choosing to continue.
  const requestHeaders = await headers();
  const context = redirectContextFromHeaders(requestHeaders);
  const rules =
    await getDatabase()`SELECT id,position,device_type AS "deviceType",os,country,language,destination_url AS "destinationUrl"
    FROM smartlink_redirect_rules WHERE link_id=${row.id}::uuid AND enabled=true ORDER BY position`;
  const typedRules: RedirectRule[] = rules.map((rule) => ({
    id: String(rule.id),
    position: Number(rule.position),
    deviceType: typeof rule.deviceType === "string" ? rule.deviceType : null,
    os: typeof rule.os === "string" ? rule.os : null,
    country: typeof rule.country === "string" ? rule.country : null,
    language: typeof rule.language === "string" ? rule.language : null,
    destinationUrl: String(rule.destinationUrl),
  }));
  const matched = matchRedirectRule(typedRules, context);
  if (matched.destinationUrl) row.destination_url = matched.destinationUrl;
  row.redirect_rule_match = matched.reason;

  if (row.password_hash && !passwordAuthorized)
    return {
      kind: "password_required",
      linkId: row.id,
      linkRevision: row.link_revision,
    };
  const now = Date.now();
  const expires = row.expires_at ? new Date(String(row.expires_at)).getTime() : null;
  const scheduleEnd = row.scheduled_end_at
    ? new Date(String(row.scheduled_end_at)).getTime()
    : null;
  const scheduleStart = row.scheduled_start_at
    ? new Date(String(row.scheduled_start_at)).getTime()
    : null;
  if (
    (expires !== null && expires <= now) ||
    (scheduleEnd !== null && scheduleEnd <= now)
  ) {
    await recordLinkExpiration(row.id);
    return {
      kind: "expired",
      message: String(row.expiration_message ?? "This link has expired."),
      destination: destinationUrl(row.expired_destination),
    };
  }
  if (scheduleStart !== null && scheduleStart > now)
    return {
      kind: "scheduled",
      startsAt: new Date(scheduleStart),
      timezone: String(row.scheduled_timezone || "UTC"),
    };
  if (row.single_use === true && row.redeemed_at && !allowCompleted)
    return { kind: "used" };
  const capped =
    (row.max_visits !== null &&
      Number(row.notice_openings) >= Number(row.max_visits)) ||
    (row.max_completed_visits !== null &&
      Number(row.completed_visits) >= Number(row.max_completed_visits));
  if (capped && !allowCompleted)
    return {
      kind: "limited",
      message: String(
        row.usage_limit_message ?? "This link has reached its usage limit.",
      ),
      destination: destinationUrl(row.usage_limit_destination),
    };
  if (row.collection_enabled !== true || !countNotice)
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
    const latestExpires = latest.expires_at
      ? new Date(String(latest.expires_at)).getTime()
      : null;
    const latestScheduleEnd = latest.scheduled_end_at
      ? new Date(String(latest.scheduled_end_at)).getTime()
      : null;
    if (
      (latestExpires !== null && latestExpires <= Date.now()) ||
      (latestScheduleEnd !== null && latestScheduleEnd <= Date.now())
    ) {
      await recordLinkExpiration(latest.id);
      return {
        kind: "expired",
        message: String(latest.expiration_message ?? "This link has expired."),
        destination: destinationUrl(latest.expired_destination),
      };
    }
    if (
      latest.scheduled_start_at &&
      new Date(String(latest.scheduled_start_at)).getTime() > Date.now()
    )
      return {
        kind: "scheduled",
        startsAt: new Date(String(latest.scheduled_start_at)),
        timezone: String(latest.scheduled_timezone || "UTC"),
      };
    if (latest.single_use === true && latest.redeemed_at) return { kind: "used" };
    if (
      (latest.max_visits !== null &&
        Number(latest.notice_openings) >= Number(latest.max_visits)) ||
      (latest.max_completed_visits !== null &&
        Number(latest.completed_visits) >= Number(latest.max_completed_visits))
    )
      return {
        kind: "limited",
        message: String(
          latest.usage_limit_message ?? "This link has reached its usage limit.",
        ),
        destination: destinationUrl(latest.usage_limit_destination),
      };
    if (latest.collection_enabled !== true) return { kind: "ready", link: latest };
    return { kind: "unavailable" };
  }
  const settings =
    await getDatabase()`SELECT notice_extra,retention_days,collection_enabled,revision FROM smartlink_settings WHERE singleton`;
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
  options: {
    fallbackUrl?: unknown;
    templateId?: string | null;
    targetPlatform?: string | null;
    appLinkMetadata?: {
      appId: string;
      contentTypeId: string;
      contentId: string | null;
    } | null;
  } = {},
): Promise<{ slug: string; internalNumber: number } | null> {
  const inspected = validatePublicUniversalDestination(urlValue, options.templateId);
  if (!inspected)
    throw new Error("Enter a supported public URL, URI or Android intent.");
  const custom = typeof aliasValue === "string" && aliasValue.length > 0;
  const appLinkMetadata = options.appLinkMetadata ?? null;
  if (appLinkMetadata) {
    const allowedContentTypes = getAppContentTypes(appLinkMetadata.appId);
    if (
      !allowedContentTypes.length ||
      (appLinkMetadata.contentTypeId !== "unknown" &&
        !allowedContentTypes.some(
          (item) => item.id === appLinkMetadata.contentTypeId,
        )) ||
      (appLinkMetadata.contentId !== null &&
        (typeof appLinkMetadata.contentId !== "string" ||
          appLinkMetadata.contentId.length > 256 ||
          /[\u0000-\u001f]/u.test(appLinkMetadata.contentId)))
    ) {
      throw new Error("Invalid detected app/content metadata.");
    }
  }
  if (custom) {
    const alias = aliasValue as string;
    if (!isValidCustomAlias(alias) || isReservedRoute(alias))
      throw new Error("Invalid short code.");
  }

  const fallbackInput =
    options.fallbackUrl === undefined ||
    (options.fallbackUrl === "" &&
      ["whatsapp-share-link", "whatsapp-in-app-browser"].includes(
        inspected.templateId ?? "",
      ))
      ? inspected.embeddedFallbackUrl
      : options.fallbackUrl;
  const explicitFallback =
    fallbackInput === undefined || fallbackInput === ""
      ? null
      : publicHttpsFallback(fallbackInput);
  if (
    options.fallbackUrl !== undefined &&
    options.fallbackUrl !== "" &&
    !explicitFallback
  )
    throw new Error("Website fallback must be a valid public HTTPS URL.");
  const hasAppRoute = inspected.hasAppRoute === true;
  if (!hasAppRoute && explicitFallback)
    throw new Error("A separate website fallback is only used for app-opening links.");

  const templateId = inspected.templateId;
  let policyVersion = 1;
  if (hasAppRoute && !templateId && inspected.destinationType !== "web")
    throw new Error("This URI has no enabled link template.");
  if (templateId) {
    const templateRows = await getDatabase().query(
      `SELECT policy_version,platforms FROM smartlink_link_templates
       WHERE template_id=$1::varchar(120) AND enabled=true AND publication_status='enabled'`,
      [templateId],
    );
    const template = templateRows[0] as
      { policy_version: number | string; platforms: string[] } | undefined;
    if (!template) throw new Error("This link template is not enabled.");
    policyVersion = Number(template.policy_version);
    if (!Number.isSafeInteger(policyVersion) || policyVersion < 1)
      throw new Error("The selected link template has an invalid policy version.");
    const requestedPlatform = options.targetPlatform ?? inspected.targetPlatform;
    if (
      requestedPlatform &&
      !template.platforms.includes("all") &&
      !template.platforms.includes(requestedPlatform)
    )
      throw new Error("Choose a platform supported by this link template.");
  }

  const targetPlatform = options.targetPlatform ?? inspected.targetPlatform;
  if (
    targetPlatform !== null &&
    targetPlatform !== undefined &&
    !["android", "ios", "windows", "macos", "linux", "all"].includes(targetPlatform)
  )
    throw new Error("Choose a supported target platform.");

  const fallbackStore = hasAppRoute
    ? resolveExternalFallback(
        inspected.destination,
        inspected.destinationType,
        explicitFallback,
        null,
        getSiteUrl().href,
      )
    : inspected.destination;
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
          name,slug,destination_url,fallback_url,status,source,internal_number,is_custom_alias,
          destination_type,destination_scheme,target_platform,template_id,external_fallback_url,policy_version,
          app_link_app,app_link_content_type,app_link_content_id
        )
        SELECT 'Link ' || number::text,$1::varchar(32),$2::text,$3::text,'active','public_shortener',number,$4::boolean,
          $5::text,$6::varchar(32),$7::text,$8::varchar(120),$9::text,$10::integer,$11::varchar(64),$12::varchar(64),$13::varchar(256)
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
      [
        slug,
        inspected.destination,
        fallbackStore,
        custom,
        inspected.destinationType,
        inspected.scheme,
        targetPlatform ?? null,
        templateId,
        explicitFallback,
        policyVersion,
        appLinkMetadata?.appId ?? null,
        appLinkMetadata?.contentTypeId ?? null,
        appLinkMetadata?.contentId ?? null,
      ],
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

export async function publicExternalLandingTarget(
  linkId: string,
  linkRevision: number,
  destination: string,
  _requestUrl: string,
): Promise<string | null> {
  const inspected = validatePublicUniversalDestination(destination);
  if (!inspected) return null;
  const rows = await getDatabase().query(
    `SELECT s.template_id,s.fallback_url,s.external_fallback_url,s.policy_version AS link_policy,
            t.enabled AS template_enabled,t.publication_status,t.policy_version AS template_policy
     FROM smartlinks s
     LEFT JOIN smartlink_link_templates t ON t.template_id=CASE
       WHEN s.template_id='whatsapp-in-app-browser' THEN 'whatsapp-share-link'
       ELSE s.template_id END
     WHERE s.id=$1::uuid AND s.link_revision=$2::integer
       AND s.destination_url=$3::text AND s.status='active'
       AND s.archived_at IS NULL AND s.deleted_at IS NULL
       AND s.security_status NOT IN ('quarantined','blocked')
       AND (s.expires_at IS NULL OR s.expires_at>clock_timestamp())
       AND (s.scheduled_start_at IS NULL OR s.scheduled_start_at<=clock_timestamp())
       AND (s.scheduled_end_at IS NULL OR s.scheduled_end_at>clock_timestamp())
     LIMIT 1`,
    [linkId, linkRevision, destination],
  );
  const row = rows[0] as
    | {
        template_id: string | null;
        fallback_url: string | null;
        external_fallback_url: string | null;
        template_enabled: boolean | null;
        publication_status: string | null;
        template_policy: number | string | null;
        link_policy: number | string;
      }
    | undefined;
  if (!row) return null;
  if (
    inspected.hasAppRoute &&
    row.template_id &&
    row.template_id !== "website" &&
    (row.template_enabled !== true ||
      row.publication_status !== "enabled" ||
      Number(row.template_policy) !== Number(row.link_policy))
  ) {
    return null;
  }
  if (inspected.destinationType === "web") return destinationUrl(inspected.destination);
  return (
    publicHttpsFallback(row.external_fallback_url) ??
    publicHttpsFallback(row.fallback_url) ??
    publicHttpsFallback(inspected.embeddedFallbackUrl) ??
    publicHttpsFallback(inspected.nestedWebUrl)
  );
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
