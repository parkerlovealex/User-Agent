import "server-only";
import { createHmac } from "node:crypto";
import { getDatabase } from "./database";
import { fieldNames, type Availability } from "./device-fields";
import { detectClient } from "./user-agent-detection";
import { parseDeepUserAgent, type DeepUaSignals } from "./deep-ua-parser";
import { buildCatalogObservation } from "./device-catalog-fields";
import { logApiError } from "./diagnostics";
import { normalizeObservations, type Observations } from "./collection-validation";
import { getClientIp, hashRateLimitKey, requiredSecret } from "./request-security";
import { collectionNotice } from "./notice";
import { tokenLifetime, type Opening } from "./opening";
import {
  fingerprintFor,
  fingerprintV2For,
  assessTrust,
  trustPolicy,
} from "./device-intelligence";
import { readVercelMetadata } from "./vercel-metadata";
import { destinationUrl } from "./validation";
import { validatePublicUniversalDestination } from "./universal-link-policy";
import { isValidVisitorCookie, VISITOR_COOKIE_NAME } from "./shortener-shared";

function decisionKey(opening: Opening) {
  return hashRateLimitKey(`smartlink-decision:${opening.reference}`);
}

type Policy = {
  destination_url: string;
  fallback_url: string;
  destination_type: "web" | "android_intent" | "custom_uri" | "system_uri";
  template_id: string | null;
  retention_days: number;
  notice_extra: string;
  pending: boolean;
};

export async function activePolicy(opening: Opening): Promise<Policy | null> {
  const rows = await getDatabase()`
    SELECT s.destination_url,s.fallback_url,s.destination_type,s.template_id,c.retention_days,c.notice_extra,
      EXISTS (SELECT 1 FROM rate_limit_buckets WHERE bucket_key_hash=${decisionKey(opening)}::char(64)
        AND window_start='epoch' AND request_count=1 AND expires_at>clock_timestamp()) AS pending
    FROM smartlinks s CROSS JOIN smartlink_settings c
    WHERE s.id=${opening.link}::uuid AND s.status='active' AND s.archived_at IS NULL AND s.deleted_at IS NULL
      AND s.security_status NOT IN ('quarantined','blocked')
      AND (s.expires_at IS NULL OR s.expires_at>clock_timestamp())
      AND (s.scheduled_start_at IS NULL OR s.scheduled_start_at<=clock_timestamp())
      AND (s.scheduled_end_at IS NULL OR s.scheduled_end_at>clock_timestamp())
      AND (s.single_use=false OR s.redeemed_at IS NULL)
      AND (s.max_completed_visits IS NULL OR s.completed_visits<s.max_completed_visits)
      AND (s.template_id IS NULL OR EXISTS (
        SELECT 1 FROM smartlink_link_templates t
        WHERE t.template_id=s.template_id AND t.enabled=true
          AND t.publication_status='enabled' AND t.policy_version=s.policy_version
      ))
      AND c.collection_enabled AND c.revision=${opening.revision}::integer AND s.link_revision=${opening.linkRevision}::integer`;
  const p = rows[0] as Policy | undefined;
  return p &&
    validatePublicUniversalDestination(p.destination_url, p.template_id) &&
    destinationUrl(p.fallback_url)
    ? p
    : null;
}

export async function fallbackForLink(linkId: string, linkRevision: number) {
  const rows = await getDatabase().query(
    `SELECT CASE
      WHEN (expires_at IS NOT NULL AND expires_at<=clock_timestamp()) OR (scheduled_end_at IS NOT NULL AND scheduled_end_at<=clock_timestamp()) THEN expired_destination
      WHEN max_completed_visits IS NOT NULL AND completed_visits>=max_completed_visits
        THEN usage_limit_destination
      ELSE fallback_url
    END AS fallback_url
    FROM smartlinks WHERE id=$1::uuid AND status='active' AND archived_at IS NULL AND deleted_at IS NULL
      AND security_status NOT IN ('quarantined','blocked')
      AND (scheduled_start_at IS NULL OR scheduled_start_at<=clock_timestamp())
      AND (single_use=false OR redeemed_at IS NULL) AND link_revision=$2::integer`,
    [linkId, linkRevision],
  );
  return destinationUrl(rows[0]?.fallback_url);
}

// Every write rechecks and locks the live policy and link. $3 bounds time spent waiting on locks.
const eligible = (linkRevisionParam: 8 | 9 | 11 | 17) => `eligible AS MATERIALIZED (
  SELECT s.id,s.destination_url,s.fallback_url,
    c.retention_days,c.notice_extra,s.max_completed_visits,s.completed_visits,s.usage_limit_destination
  FROM smartlinks s CROSS JOIN smartlink_settings c
  WHERE s.id=$1::uuid AND s.status='active' AND s.archived_at IS NULL AND s.deleted_at IS NULL
    AND s.security_status NOT IN ('quarantined','blocked')
    AND (s.expires_at IS NULL OR s.expires_at>clock_timestamp())
    AND (s.scheduled_start_at IS NULL OR s.scheduled_start_at<=clock_timestamp())
    AND (s.scheduled_end_at IS NULL OR s.scheduled_end_at>clock_timestamp())
    AND (s.single_use=false OR s.redeemed_at IS NULL)
    AND (s.max_visits IS NULL OR s.notice_openings<=s.max_visits)
    AND (s.template_id IS NULL OR EXISTS (
      SELECT 1 FROM smartlink_link_templates t
      WHERE t.template_id=s.template_id AND t.enabled=true
        AND t.publication_status='enabled' AND t.policy_version=s.policy_version
    ))
    AND c.singleton AND c.collection_enabled
    AND c.revision=$2::integer AND s.link_revision=$${linkRevisionParam}::integer AND clock_timestamp()<$3::timestamptz
  FOR UPDATE OF s,c
)`;

// The epoch window is reserved for single-use HMACs. 1 = accepted and pending, 2 = closed.
// Marker expiry outlasts both the original opening and even a last-moment grant.
export async function recordChoice(opening: Opening, decision: "accept" | "decline") {
  const windowStart = Math.floor(Date.now() / 60_000) * 60_000;
  const end = opening.issued + tokenLifetime.opening;
  const rows = await getDatabase().query(
    `WITH ${eligible(9)}, budget AS (
      INSERT INTO rate_limit_buckets(bucket_key_hash,window_start,request_count,expires_at)
      SELECT $6::char(64),$7::timestamptz,1,$7::timestamptz+interval '2 minutes' FROM eligible
      ON CONFLICT (bucket_key_hash,window_start) DO UPDATE
      SET request_count=rate_limit_buckets.request_count+1 WHERE rate_limit_buckets.request_count<=600
      RETURNING request_count
    ), decided AS (
      INSERT INTO rate_limit_buckets(bucket_key_hash,window_start,request_count,expires_at)
      SELECT $4::char(64),'epoch',CASE WHEN $5::text='accept' THEN 1 ELSE 2 END,$8::timestamptz
      FROM eligible WHERE EXISTS (SELECT FROM budget WHERE request_count<=600)
        AND ($5::text='decline' OR EXISTS (SELECT 1 FROM smartlinks cap WHERE cap.id=$1::uuid
          AND (cap.max_completed_visits IS NULL OR cap.completed_visits<cap.max_completed_visits)
          AND (cap.max_visits IS NULL OR cap.notice_openings<cap.max_visits)))
        AND clock_timestamp()<$3::timestamptz
      ON CONFLICT DO NOTHING RETURNING 1
    ), declined AS (
      INSERT INTO smartlink_clicks(smartlink_id,clicked_at,consent_status,expires_at)
      SELECT id,statement_timestamp(),'declined',statement_timestamp()+make_interval(days=>retention_days)
      FROM eligible CROSS JOIN decided WHERE $5::text='decline'
      RETURNING 1
    ), choice_count AS (
      UPDATE smartlinks
      SET notice_openings=notice_openings+CASE WHEN $5::text='accept' THEN 1 ELSE 0 END,
          cancelled_visits=cancelled_visits+CASE WHEN $5::text='decline' THEN 1 ELSE 0 END
      WHERE id=$1::uuid AND EXISTS(SELECT FROM decided)
      RETURNING id
    )
    SELECT EXISTS(SELECT FROM decided) AS applied,EXISTS(SELECT FROM budget WHERE request_count<=600) AS allowed,
      (SELECT fallback_url FROM eligible) AS fallback_url`,
    [
      opening.link,
      opening.revision,
      new Date(end).toISOString(),
      decisionKey(opening),
      decision,
      hashRateLimitKey(`smartlink-choices:${opening.link}:${windowStart}`),
      new Date(windowStart).toISOString(),
      new Date(end + tokenLifetime.accepted).toISOString(),
      opening.linkRevision,
    ],
  );
  const row = rows[0];
  return {
    applied: row.applied === true,
    limited: !!row.fallback_url && !row.allowed,
    fallback: destinationUrl(row.fallback_url),
  };
}

const redeem = `redeemed AS (
  UPDATE rate_limit_buckets SET request_count=2
  WHERE bucket_key_hash=$4::char(64) AND window_start='epoch' AND request_count=1 AND expires_at>clock_timestamp()
    AND EXISTS (SELECT FROM eligible) AND clock_timestamp()<$3::timestamptz RETURNING 1
)`;

export async function recordRejection(
  reason: "invalid_token" | "invalid_payload",
  grant?: Opening,
) {
  const blank = normalizeObservations({});
  if (!blank) throw new Error("Missing empty observation schema.");
  const assessment = assessTrust(blank, new Headers(), {
    fingerprintHour: 0,
    ipHour: 0,
    rapid: false,
    returning: false,
    tokenValid: reason !== "invalid_token",
    payloadTampered: reason === "invalid_payload",
  });
  // A malformed submission closes its own pending grant in the same statement.
  // A bad signature has no trusted identifiers. Only its anonymous daily total is updated.
  const rows = await getDatabase().query(
    `WITH ${eligible(11)}, ${redeem}
     INSERT INTO smartlink_security_counts(bucket_day,reason,trust_score,risk_level,
       positive_reasons,negative_reasons,risk_explanation,trust_score_version,
       trust_evidence_categories,expires_at)
     SELECT (now() AT TIME ZONE 'UTC')::date,$5::text,$6::smallint,$7::text,$8::jsonb,$9::jsonb,$10::text,
       $12::varchar(32),$13::jsonb,
       (date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')+make_interval(days=>least(7,c.retention_days))
     FROM smartlink_settings c WHERE c.singleton AND c.collection_enabled
       AND ($1::uuid IS NULL OR EXISTS(SELECT FROM redeemed))
     ON CONFLICT (bucket_day,reason) DO UPDATE SET
       request_count=smartlink_security_counts.request_count+1,
       expires_at=least(smartlink_security_counts.expires_at,EXCLUDED.expires_at)
     RETURNING 1`,
    [
      grant?.link ?? null,
      grant?.revision ?? null,
      grant ? new Date(grant.issued + tokenLifetime.accepted).toISOString() : null,
      grant ? decisionKey(grant) : null,
      reason,
      assessment.score,
      assessment.level,
      JSON.stringify(assessment.positiveReasons),
      JSON.stringify(assessment.negativeReasons),
      assessment.explanation,
      grant?.linkRevision ?? null,
      assessment.version,
      JSON.stringify(assessment.evidenceCategories),
    ],
  );
  return rows.length > 0;
}

const evidenceColumns = [
  ...fieldNames,
  "client_hints",
  "detection_sources",
  "detection_confidence",
  "availability",
  "fingerprint_hash",
  "fingerprint_version",
  "raw_payload",
  "normalized_signals",
  "ip_address",
  "user_agent",
  "advanced_signals",
  "vercel_metadata",
  "visitor_cookie_hash",
  "request_metadata",
  "deep_ua_signals",
];

// This catalog supplies every SQL identifier below. Visitor values only enter bound parameters.
function evidenceFor(headers: Headers, data: Observations) {
  const detected = detectClient(headers, data);
  const deepUa = parseDeepUserAgent(headers, data);
  const values: Record<string, unknown> = {};
  const sources: Record<string, string> = {},
    confidence: Record<string, string | null> = {},
    availability: Record<string, Availability> = {};
  for (const name of fieldNames) {
    const field = detected.fields[name];
    values[name] = field.value;
    sources[name] = field.source;
    confidence[name] = field.confidence;
    availability[name] = field.availability;
  }
  for (const key of Object.keys(detected.hints) as (keyof typeof detected.hints)[]) {
    const name = `client_hints.${key}`,
      source = detected.hintSources[key];
    sources[name] = source ?? "Unavailable";
    confidence[name] = source ? "High" : null;
    availability[name] = source ? "Available" : "Not Available";
  }
  return {
    ...values,
    client_hints: detected.hints,
    detection_sources: sources,
    detection_confidence: confidence,
    availability,
    deep_ua_signals: deepUa,
  };
}

// Neon's HTTP batch has no application callback inside the transaction. Evaluate the central policy
// for its small set of frequency outcomes. SQL selects the actual outcome under the device/IP locks.
function assessmentsFor(
  data: Observations,
  headers: Headers,
  hasFingerprint: boolean,
  hasIp: boolean,
) {
  const options = [false, true];
  const rows = [];
  for (const returning of hasFingerprint ? options : [false]) {
    for (const rapid of returning ? options : [false]) {
      for (const fingerprintBusy of returning ? options : [false]) {
        for (const ipBusy of hasIp ? options : [false]) {
          const result = assessTrust(data, headers, {
            returning,
            rapid,
            fingerprintHour: fingerprintBusy ? trustPolicy.fingerprintPerHour : 0,
            ipHour: ipBusy ? trustPolicy.ipPerHour : 0,
          });
          rows.push({
            is_returning: returning,
            is_rapid: rapid,
            fingerprint_busy: fingerprintBusy,
            ip_busy: ipBusy,
            trust_score: result.score,
            risk_level: result.level,
            positive_reasons: result.positiveReasons,
            negative_reasons: result.negativeReasons,
            risk_explanation: result.explanation,
            trust_score_version: result.version,
            trust_evidence_categories: result.evidenceCategories,
          });
        }
      }
    }
  }
  return rows;
}

const clientHintHeaderNames = [
  "sec-ch-ua",
  "sec-ch-ua-platform",
  "sec-ch-ua-mobile",
  "sec-ch-ua-model",
  "sec-ch-ua-platform-version",
  "sec-ch-ua-arch",
  "sec-ch-ua-bitness",
  "sec-ch-ua-full-version-list",
  "sec-ch-ua-wow64",
  "sec-ch-ua-form-factors",
  "sec-ch-device-memory",
  "device-memory",
  "sec-ch-dpr",
  "dpr",
  "sec-ch-viewport-width",
  "viewport-width",
  "sec-ch-width",
  "width",
] as const;

function boundedHeader(headers: Headers, name: string, maximum: number) {
  const value = headers.get(name)?.trim();
  return value && value.length <= maximum ? value : null;
}

function requestMetadata(headers: Headers, originalReferrer: string | null) {
  const clientHintHeaders: Record<string, string> = {};
  for (const name of clientHintHeaderNames) {
    const value = boundedHeader(headers, name, 2048);
    if (value) clientHintHeaders[name] = value;
  }
  return {
    referrer: originalReferrer,
    acceptLanguage: boundedHeader(headers, "accept-language", 2048),
    requestedWith: boundedHeader(headers, "x-requested-with", 200),
    accept: boundedHeader(headers, "accept", 500),
    acceptEncoding: boundedHeader(headers, "accept-encoding", 200),
    secFetchDest: boundedHeader(headers, "sec-fetch-dest", 50),
    secFetchMode: boundedHeader(headers, "sec-fetch-mode", 50),
    secFetchSite: boundedHeader(headers, "sec-fetch-site", 50),
    upgradeInsecureRequests: boundedHeader(headers, "upgrade-insecure-requests", 10),
    clientHintHeaders,
  };
}

export function visitorCookieHash(headers: Headers) {
  const cookieHeader = headers.get("cookie") ?? "";
  const raw = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${VISITOR_COOKIE_NAME}=`))
    ?.slice(VISITOR_COOKIE_NAME.length + 1);
  if (!isValidVisitorCookie(raw)) return null;
  return createHmac("sha256", requiredSecret("SESSION_SECRET"))
    .update("smartlink-visitor-cookie-v1\0")
    .update(raw)
    .digest("hex");
}

function serverOnlyValues(opening: Opening, headers: Headers) {
  const blank = normalizeObservations({});
  if (!blank) throw new Error("Missing empty observation schema.");
  const safeHeaders = new Headers(headers);
  const boundedNames = [
    "user-agent",
    "accept-language",
    "referer",
    ...clientHintHeaderNames,
  ];
  for (const name of boundedNames) {
    const value = safeHeaders.get(name);
    const maximum = name === "user-agent" ? 8192 : 2048;
    if (value && value.length > maximum) safeHeaders.delete(name);
  }
  const evidence = evidenceFor(safeHeaders, blank);
  const ipAddress = getClientIp(headers);
  const ua = boundedHeader(safeHeaders, "user-agent", 8192);
  return {
    ...evidence,
    deep_ua_signals: {},
    raw_payload: null,
    normalized_signals: {},
    ip_address: ipAddress,
    user_agent: ua,
    advanced_signals: {},
    vercel_metadata: readVercelMetadata(headers),
    visitor_cookie_hash: visitorCookieHash(headers),
    request_metadata: requestMetadata(safeHeaders, opening.referrer),
  };
}

export async function recordServerOnlyClick(
  opening: Opening,
  headers: Headers,
): Promise<string | null> {
  const values = serverOnlyValues(opening, headers);
  const windowStart = Math.floor(Date.now() / 60_000) * 60_000;
  const end = opening.issued + tokenLifetime.opening;
  const settingRows =
    await getDatabase()`SELECT retention_days,notice_extra FROM smartlink_settings WHERE singleton`;
  const notice = collectionNotice(
    Number(settingRows[0]?.retention_days ?? 90),
    String(settingRows[0]?.notice_extra ?? ""),
  );
  const rows = await getDatabase().query(
    `WITH ${eligible(8)}, budget AS (
      INSERT INTO rate_limit_buckets(bucket_key_hash,window_start,request_count,expires_at)
      SELECT $5::char(64),$6::timestamptz,1,$6::timestamptz+interval '2 minutes' FROM eligible
      ON CONFLICT (bucket_key_hash,window_start) DO UPDATE
      SET request_count=rate_limit_buckets.request_count+1
      WHERE rate_limit_buckets.request_count<=600
      RETURNING request_count
    ), decided AS (
      INSERT INTO rate_limit_buckets(bucket_key_hash,window_start,request_count,expires_at)
      SELECT $4::char(64),'epoch',2,$7::timestamptz FROM eligible
      WHERE EXISTS (SELECT FROM budget WHERE request_count<=600)
        AND clock_timestamp()<$3::timestamptz
        AND EXISTS (
          SELECT 1 FROM smartlinks cap
          WHERE cap.id=$1::uuid
            AND (cap.max_completed_visits IS NULL OR cap.completed_visits<cap.max_completed_visits)
            AND (
              cap.max_visits IS NULL OR cap.notice_openings<cap.max_visits OR EXISTS (
                SELECT 1 FROM rate_limit_buckets prior
                WHERE prior.bucket_key_hash=$4::char(64)
                  AND prior.window_start='epoch'
                  AND prior.request_count=1
                  AND prior.expires_at>clock_timestamp()
              )
            )
        )
      ON CONFLICT (bucket_key_hash,window_start) DO UPDATE
      SET request_count=2
      WHERE rate_limit_buckets.request_count=1
        AND rate_limit_buckets.expires_at>clock_timestamp()
      RETURNING (xmax=0) AS fresh_decision
    ), completed AS (
      UPDATE smartlinks s SET completed_visits=s.completed_visits+1,
        notice_openings=s.notice_openings+CASE WHEN EXISTS(SELECT 1 FROM decided WHERE fresh_decision) THEN 1 ELSE 0 END,
        redeemed_at=CASE WHEN s.single_use THEN statement_timestamp() ELSE s.redeemed_at END
      FROM eligible e WHERE s.id=e.id AND EXISTS(SELECT FROM decided)
        AND (s.max_completed_visits IS NULL OR s.completed_visits<s.max_completed_visits)
        AND (s.single_use=false OR s.redeemed_at IS NULL)
      RETURNING s.id,s.single_use
    ), single_use_event AS (
      INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
      SELECT id,'system','single_use_redeemed',jsonb_build_object('method','server_only')
      FROM completed WHERE single_use RETURNING id
    ), inserted AS (
      INSERT INTO smartlink_clicks(
        smartlink_id,click_reference,clicked_at,consent_status,notice_revision,consent_notice,expires_at,
        duplicate_device,positive_reasons,negative_reasons,trust_evidence_categories,
        fingerprint_v2_duplicate_candidate,fingerprint_v2_match_count,fingerprint_v2_signal_count,
        ${evidenceColumns.join(",")}
      )
      SELECT e.id,$9::uuid,statement_timestamp(),'server_only',$2::integer,$10::text,
        statement_timestamp()+make_interval(days=>e.retention_days),false,'[]'::jsonb,'[]'::jsonb,'[]'::jsonb,
        false,0,0,${evidenceColumns.map((name) => `v.${name}`).join(",")}
      FROM eligible e CROSS JOIN decided CROSS JOIN completed
      CROSS JOIN jsonb_populate_record(NULL::smartlink_clicks,$11::jsonb) v
      ON CONFLICT (click_reference) DO NOTHING
      RETURNING 1
    )
    SELECT (SELECT CASE WHEN e.max_completed_visits IS NOT NULL AND e.completed_visits>=e.max_completed_visits
        THEN e.usage_limit_destination ELSE e.destination_url END FROM eligible e) AS redirect,
      EXISTS(SELECT FROM inserted) AS recorded`,
    [
      opening.link,
      opening.revision,
      new Date(end).toISOString(),
      decisionKey(opening),
      hashRateLimitKey(`smartlink-choices:${opening.link}:${windowStart}`),
      new Date(windowStart).toISOString(),
      new Date(end + tokenLifetime.accepted).toISOString(),
      opening.linkRevision,
      opening.reference,
      notice,
      JSON.stringify(values),
    ],
  );
  const redirect = rows[0]?.redirect;
  return typeof redirect === "string" && validatePublicUniversalDestination(redirect)
    ? redirect
    : null;
}

export async function saveClick(
  grant: Opening,
  policy: Policy,
  headers: Headers,
  data: Observations,
  rawPayload: Record<string, unknown>,
  ipAddress: string | null,
) {
  const secret = requiredSecret("SESSION_SECRET");
  const fingerprint = fingerprintFor(data, headers, secret);
  const fingerprintV2 = fingerprintV2For(data, headers, secret);
  const vercelMetadata = readVercelMetadata(headers);
  const values = {
    ...evidenceFor(headers, data),
    fingerprint_hash: fingerprint.hash,
    fingerprint_version: fingerprint.version,
    normalized_signals: fingerprint.signals,
    raw_payload: rawPayload,
    ip_address: ipAddress,
    user_agent: boundedHeader(headers, "user-agent", 8192) ?? data.ua,
    advanced_signals: data.advanced,
    vercel_metadata: vercelMetadata,
    visitor_cookie_hash: visitorCookieHash(headers),
    request_metadata: requestMetadata(headers, grant.referrer),
  };
  const sql = getDatabase();
  const [, , , inserted] = await sql.transaction(
    [
      // Distinct namespaces and a fixed acquisition order avoid cycles. Canonical inet handles IPv6 aliases.
      sql`SELECT pg_advisory_xact_lock(193743,hashtext(${fingerprint.hash}::text)) WHERE ${fingerprint.hash}::text IS NOT NULL`,
      sql`SELECT pg_advisory_xact_lock(193744,hashtext(host(${ipAddress}::inet))) WHERE ${ipAddress}::inet IS NOT NULL`,
      sql`SELECT pg_advisory_xact_lock(193745,hashtext(${fingerprintV2.hash}::text)) WHERE ${fingerprintV2.hash}::text IS NOT NULL`,
      sql.query(
        `WITH ${eligible(17)}, ${redeem}, completed AS (
        UPDATE smartlinks s SET completed_visits=s.completed_visits+1,
          redeemed_at=CASE WHEN s.single_use THEN statement_timestamp() ELSE s.redeemed_at END
        FROM eligible e WHERE s.id=e.id AND EXISTS(SELECT FROM redeemed)
          AND (s.max_completed_visits IS NULL OR s.completed_visits<s.max_completed_visits)
          AND (s.single_use=false OR s.redeemed_at IS NULL)
        RETURNING s.id,s.single_use
      ), single_use_event AS (
        INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
        SELECT id,'system','single_use_redeemed',jsonb_build_object('method','client_collection')
        FROM completed WHERE single_use RETURNING id
      ), device_history AS (
        SELECT count(*)>0 AS is_returning,
          coalesce(bool_or(clicked_at>=statement_timestamp()-make_interval(secs=>$9::int)),false) AS is_rapid,
          count(*) FILTER (WHERE clicked_at>=statement_timestamp()-interval '1 hour') >= $10::int AS fingerprint_busy
        FROM (SELECT clicked_at FROM smartlink_clicks
          WHERE fingerprint_hash=$5::text AND fingerprint_version=$6::varchar(16) AND expires_at>statement_timestamp()
          ORDER BY clicked_at DESC LIMIT $10::int) recent
      ), ip_history AS (
        SELECT count(*) >= $11::int AS ip_busy FROM (
          SELECT 1 FROM smartlink_clicks WHERE ip_address=$7::inet AND expires_at>statement_timestamp()
            AND clicked_at>=statement_timestamp()-interval '1 hour' LIMIT $11::int) recent
      ), v2_history AS (
        SELECT count(*)::int AS match_count FROM (
          SELECT 1 FROM smartlink_clicks
          WHERE $18::text IS NOT NULL AND fingerprint_v2_hash=$18::text
            AND expires_at>statement_timestamp()
          ORDER BY clicked_at DESC LIMIT 100
        ) recent
      ), assessment AS (
        SELECT a.* FROM jsonb_to_recordset($8::jsonb) AS a(
          is_returning boolean,is_rapid boolean,fingerprint_busy boolean,ip_busy boolean,
          trust_score smallint,risk_level text,positive_reasons jsonb,negative_reasons jsonb,
          risk_explanation text,trust_score_version text,trust_evidence_categories jsonb)
        JOIN device_history USING(is_returning,is_rapid,fingerprint_busy) JOIN ip_history USING(ip_busy)
      )
      INSERT INTO smartlink_clicks(smartlink_id,click_reference,clicked_at,consent_status,consented_at,notice_revision,
        consent_notice,expires_at,collected_at,duplicate_device,trust_score,risk_level,positive_reasons,negative_reasons,
        risk_explanation,trust_score_version,trust_evidence_categories,fingerprint_v2_hash,fingerprint_v2_version,
        fingerprint_v2_signals,fingerprint_v2_duplicate_candidate,fingerprint_v2_match_count,fingerprint_v2_signal_count,${evidenceColumns.join(",")})
      SELECT e.id,$12::uuid,statement_timestamp(),'accepted',$13::timestamptz,$2::integer,$14::text,
        statement_timestamp()+make_interval(days=>e.retention_days),statement_timestamp(),a.is_returning,
        a.trust_score,a.risk_level,a.positive_reasons,a.negative_reasons,a.risk_explanation,
        a.trust_score_version,a.trust_evidence_categories,$18::text,$19::varchar(16),$20::jsonb,
        (v2.match_count>0),v2.match_count,$21::smallint,${evidenceColumns.map((name) => `v.${name}`).join(",")}
      FROM eligible e CROSS JOIN redeemed CROSS JOIN completed CROSS JOIN assessment a CROSS JOIN v2_history v2
      CROSS JOIN jsonb_populate_record(NULL::smartlink_clicks,$15::jsonb) v
      WHERE e.destination_url=$16::text ON CONFLICT (click_reference) DO NOTHING
      RETURNING (SELECT destination_url FROM eligible) AS destination_url`,
        [
          grant.link,
          grant.revision,
          new Date(grant.issued + tokenLifetime.accepted).toISOString(),
          decisionKey(grant),
          fingerprint.hash,
          fingerprint.version,
          ipAddress,
          JSON.stringify(
            assessmentsFor(data, headers, !!fingerprint.hash, !!ipAddress),
          ),
          trustPolicy.rapidSeconds,
          trustPolicy.fingerprintPerHour,
          trustPolicy.ipPerHour,
          grant.reference,
          new Date(grant.issued).toISOString(),
          collectionNotice(policy.retention_days, policy.notice_extra),
          JSON.stringify(values),
          policy.destination_url,
          grant.linkRevision,
          fingerprintV2.hash,
          fingerprintV2.version,
          JSON.stringify(fingerprintV2.signals),
          fingerprintV2.availableSignalCount,
        ],
      ),
    ],
    { isolationLevel: "ReadCommitted" },
  );
  const redirectValue = inserted[0]?.destination_url;
  const redirect =
    typeof redirectValue === "string" &&
    validatePublicUniversalDestination(redirectValue, policy.template_id)
      ? redirectValue
      : null;
  const deep = values.deep_ua_signals as DeepUaSignals;
  if (redirect && deep.modelCode && deep.modelCodeSource === "user_agent") {
    const catalog = buildCatalogObservation(deep);
    const catalogPayload = {
      ...catalog.values,
      model_code: deep.modelCode,
      field_evidence: catalog.field_evidence,
      evidence_grade_per_field: catalog.evidence_grade_per_field,
      capture_session_binding: catalog.capture_session_binding,
    };
    try {
      await sql.query(
        `WITH captured AS MATERIALIZED (
          SELECT id,clicked_at,fingerprint_version,(fingerprint_hash IS NOT NULL) AS has_fingerprint
          FROM smartlink_clicks
          WHERE click_reference=$1::uuid AND consent_status='accepted'
        ), incoming AS (
          SELECT c.*,r.*
          FROM captured c
          CROSS JOIN jsonb_populate_record(NULL::device_catalog,$2::jsonb) r
          WHERE r.model_code IS NOT NULL
        ), catalog AS (
          INSERT INTO device_catalog(
            model_code,brand,device_name,codename,release_date,markets_regions,chipset,cpu_cores,gpu,
            ram_options,storage_options,screen_resolution_px,ppi,dpr,logical_dpi,
            android_versions_supported,build_ids_per_version,firmware_pda_version,
            security_patch_level,security_patch_month,sku_csc_region_code,chrome_version_pairing,
            webview_version,client_hints,app_token_format,app_version_build_pairing,
            vendor_chipset_token,webview_marker_by_app,field_evidence,evidence_grade_per_field,
            capture_session_binding,model_suffix,observation_count,first_seen_at,last_seen_at
          )
          SELECT
            model_code,brand,device_name,codename,release_date,markets_regions,chipset,cpu_cores,gpu,
            ram_options,storage_options,screen_resolution_px,ppi,dpr,logical_dpi,
            android_versions_supported,build_ids_per_version,firmware_pda_version,
            security_patch_level,security_patch_month,sku_csc_region_code,chrome_version_pairing,
            webview_version,client_hints,app_token_format,app_version_build_pairing,
            vendor_chipset_token,webview_marker_by_app,field_evidence,evidence_grade_per_field,
            capture_session_binding,model_suffix,1,clicked_at,clicked_at
          FROM incoming
          ON CONFLICT(model_code) DO UPDATE SET
            brand=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'brand') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'brand') THEN EXCLUDED.brand ELSE coalesce(device_catalog.brand,EXCLUDED.brand) END,
            device_name=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'device_name') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'device_name') THEN EXCLUDED.device_name ELSE coalesce(device_catalog.device_name,EXCLUDED.device_name) END,
            codename=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'codename') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'codename') THEN EXCLUDED.codename ELSE coalesce(device_catalog.codename,EXCLUDED.codename) END,
            release_date=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'release_date') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'release_date') THEN EXCLUDED.release_date ELSE coalesce(device_catalog.release_date,EXCLUDED.release_date) END,
            markets_regions=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'markets_regions') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'markets_regions') THEN EXCLUDED.markets_regions ELSE coalesce(device_catalog.markets_regions,EXCLUDED.markets_regions) END,
            chipset=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'chipset') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'chipset') THEN EXCLUDED.chipset ELSE coalesce(device_catalog.chipset,EXCLUDED.chipset) END,
            cpu_cores=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'cpu_cores') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'cpu_cores') THEN EXCLUDED.cpu_cores ELSE coalesce(device_catalog.cpu_cores,EXCLUDED.cpu_cores) END,
            gpu=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'gpu') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'gpu') THEN EXCLUDED.gpu ELSE coalesce(device_catalog.gpu,EXCLUDED.gpu) END,
            ram_options=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'ram_options') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'ram_options') THEN EXCLUDED.ram_options ELSE coalesce(device_catalog.ram_options,EXCLUDED.ram_options) END,
            storage_options=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'storage_options') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'storage_options') THEN EXCLUDED.storage_options ELSE coalesce(device_catalog.storage_options,EXCLUDED.storage_options) END,
            screen_resolution_px=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'screen_resolution_px') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'screen_resolution_px') THEN EXCLUDED.screen_resolution_px ELSE coalesce(device_catalog.screen_resolution_px,EXCLUDED.screen_resolution_px) END,
            ppi=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'ppi') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'ppi') THEN EXCLUDED.ppi ELSE coalesce(device_catalog.ppi,EXCLUDED.ppi) END,
            dpr=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'dpr') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'dpr') THEN EXCLUDED.dpr ELSE coalesce(device_catalog.dpr,EXCLUDED.dpr) END,
            logical_dpi=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'logical_dpi') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'logical_dpi') THEN EXCLUDED.logical_dpi ELSE coalesce(device_catalog.logical_dpi,EXCLUDED.logical_dpi) END,
            android_versions_supported=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'android_versions_supported') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'android_versions_supported') THEN EXCLUDED.android_versions_supported ELSE coalesce(device_catalog.android_versions_supported,EXCLUDED.android_versions_supported) END,
            firmware_pda_version=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'firmware_pda_version') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'firmware_pda_version') THEN EXCLUDED.firmware_pda_version ELSE coalesce(device_catalog.firmware_pda_version,EXCLUDED.firmware_pda_version) END,
            security_patch_level=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'security_patch_level') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'security_patch_level') THEN EXCLUDED.security_patch_level ELSE coalesce(device_catalog.security_patch_level,EXCLUDED.security_patch_level) END,
            sku_csc_region_code=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'sku_csc_region_code') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'sku_csc_region_code') THEN EXCLUDED.sku_csc_region_code ELSE coalesce(device_catalog.sku_csc_region_code,EXCLUDED.sku_csc_region_code) END,
            chrome_version_pairing=CASE
              WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'chrome_version_pairing') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'chrome_version_pairing')
              THEN EXCLUDED.chrome_version_pairing
              WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'chrome_version_pairing') = device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'chrome_version_pairing')
              THEN merge_device_catalog_version_map(device_catalog.chrome_version_pairing,EXCLUDED.chrome_version_pairing)
              ELSE device_catalog.chrome_version_pairing END,
            webview_version=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'webview_version') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'webview_version') THEN EXCLUDED.webview_version ELSE coalesce(device_catalog.webview_version,EXCLUDED.webview_version) END,
            client_hints=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'client_hints') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'client_hints') THEN EXCLUDED.client_hints ELSE coalesce(device_catalog.client_hints,EXCLUDED.client_hints) END,
            app_token_format=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'app_token_format') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'app_token_format') THEN EXCLUDED.app_token_format ELSE coalesce(device_catalog.app_token_format,EXCLUDED.app_token_format) END,
            app_version_build_pairing=CASE
              WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'app_version_build_pairing') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'app_version_build_pairing')
              THEN EXCLUDED.app_version_build_pairing
              WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'app_version_build_pairing') = device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'app_version_build_pairing')
              THEN merge_device_catalog_app_pairings(device_catalog.app_version_build_pairing,EXCLUDED.app_version_build_pairing)
              ELSE device_catalog.app_version_build_pairing END,
            vendor_chipset_token=CASE WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'vendor_chipset_token') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'vendor_chipset_token') THEN EXCLUDED.vendor_chipset_token ELSE coalesce(device_catalog.vendor_chipset_token,EXCLUDED.vendor_chipset_token) END,
            webview_marker_by_app=CASE
              WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'webview_marker_by_app') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'webview_marker_by_app')
              THEN EXCLUDED.webview_marker_by_app
              WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'webview_marker_by_app') = device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'webview_marker_by_app')
              THEN merge_device_catalog_app_pairings(device_catalog.webview_marker_by_app,EXCLUDED.webview_marker_by_app)
              ELSE device_catalog.webview_marker_by_app END,
            build_ids_per_version=CASE
              WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'build_ids_per_version') > device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'build_ids_per_version')
              THEN EXCLUDED.build_ids_per_version
              WHEN device_catalog_evidence_rank(EXCLUDED.evidence_grade_per_field->>'build_ids_per_version') = device_catalog_evidence_rank(device_catalog.evidence_grade_per_field->>'build_ids_per_version')
              THEN merge_device_catalog_version_map(device_catalog.build_ids_per_version,EXCLUDED.build_ids_per_version)
              ELSE device_catalog.build_ids_per_version END,
            field_evidence=merge_device_catalog_field_map(device_catalog.field_evidence,EXCLUDED.field_evidence),
            evidence_grade_per_field=merge_device_catalog_field_map(device_catalog.evidence_grade_per_field,EXCLUDED.evidence_grade_per_field),
            model_suffix=coalesce(device_catalog.model_suffix,EXCLUDED.model_suffix),
            observation_count=device_catalog.observation_count+1,
            last_seen_at=greatest(device_catalog.last_seen_at,EXCLUDED.last_seen_at)
          RETURNING model_code
        )
        INSERT INTO device_catalog_capture_bindings(
          model_code,click_id,fingerprint_version,has_fingerprint,captured_at
        )
        SELECT catalog.model_code,incoming.id,incoming.fingerprint_version,
          incoming.has_fingerprint,incoming.clicked_at
        FROM catalog JOIN incoming USING(model_code)
        WHERE incoming.has_fingerprint=true AND incoming.fingerprint_version='v1'
        ON CONFLICT(click_id) DO NOTHING`,
        [grant.reference, JSON.stringify(catalogPayload)],
      );
    } catch (error) {
      // Catalog enrichment is additive and must never break the already-committed visitor redirect.
      logApiError("collection.device-catalog", error);
    }
  }
  return redirect;
}

// Records only aggregate QR attribution after the notice flow has completed.
// The QR marker is a source label, not proof of a physical camera scan.
export async function recordQrCompletedVisit(linkId: string) {
  const rows = await getDatabase().query(
    `INSERT INTO smartlink_qr_events(smartlink_id,event_type)
     SELECT s.id,'completed_visit'
     FROM smartlinks s LEFT JOIN smartlink_qr_designs q ON q.smartlink_id=s.id
     WHERE s.id=$1::uuid AND s.qr_enabled=true
       AND s.deleted_at IS NULL AND s.archived_at IS NULL
       AND (q.design IS NULL OR q.design->>'expiresAt' IS NULL OR (q.design->>'expiresAt')::timestamptz>now())
     RETURNING id`,
    [linkId],
  );
  return rows.length > 0;
}
