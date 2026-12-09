import type {
  CollectionPayload,
  DetectionResult,
  IpIntelligence,
} from "./collection-types";
import type { DatabaseClient } from "./database";

export type PersistVisitInput = {
  sql: DatabaseClient;
  sessionTokenHash: string;
  ipAddress: string | null;
  userAgent: string;
  payload: CollectionPayload;
  detection: DetectionResult;
  intelligence: IpIntelligence;
};

const SAVE_VISIT_QUERY = `
WITH session_row AS (
  INSERT INTO visitor_sessions (
    session_token_hash, consent_version, consented_at, first_seen, last_seen,
    expires_at, ip_address, user_agent, browser_name, browser_version,
    os_name, os_version, device_type, device_vendor, device_model,
    in_app_browser, detection_confidence, client_hints, language, timezone,
    screen_width, screen_height, country, country_code, region, city,
    latitude, longitude, isp, organization, asn, network_domain, proxy,
    vpn, tor, hosting, network_provider_status, traffic_class,
    traffic_confidence, traffic_reason
  )
  VALUES (
    $1, 'accepted.v1', NOW(), NOW(), NOW(), NOW() + INTERVAL '90 days',
    $2::inet, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb,
    $13::jsonb, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23,
    $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35
  )
  ON CONFLICT (session_token_hash) DO UPDATE SET
    last_seen = NOW(), expires_at = NOW() + INTERVAL '90 days',
    ip_address = EXCLUDED.ip_address, user_agent = EXCLUDED.user_agent,
    browser_name = EXCLUDED.browser_name, browser_version = EXCLUDED.browser_version,
    os_name = EXCLUDED.os_name, os_version = EXCLUDED.os_version,
    device_type = EXCLUDED.device_type, device_vendor = EXCLUDED.device_vendor,
    device_model = EXCLUDED.device_model, in_app_browser = EXCLUDED.in_app_browser,
    detection_confidence = EXCLUDED.detection_confidence,
    client_hints = EXCLUDED.client_hints, language = EXCLUDED.language,
    timezone = EXCLUDED.timezone, screen_width = EXCLUDED.screen_width,
    screen_height = EXCLUDED.screen_height, country = EXCLUDED.country,
    country_code = EXCLUDED.country_code, region = EXCLUDED.region,
    city = EXCLUDED.city, latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude,
    isp = EXCLUDED.isp, organization = EXCLUDED.organization, asn = EXCLUDED.asn,
    network_domain = EXCLUDED.network_domain, proxy = EXCLUDED.proxy,
    vpn = EXCLUDED.vpn, tor = EXCLUDED.tor, hosting = EXCLUDED.hosting,
    network_provider_status = EXCLUDED.network_provider_status,
    traffic_class = EXCLUDED.traffic_class,
    traffic_confidence = EXCLUDED.traffic_confidence,
    traffic_reason = EXCLUDED.traffic_reason, updated_at = NOW()
  RETURNING id
),
consent_row AS (
  INSERT INTO consent_records (
    session_id, consent_version, accepted_at, expires_at
  )
  SELECT id, 'accepted.v1', NOW(), NOW() + INTERVAL '90 days'
  FROM session_row
  ON CONFLICT (session_id, consent_version)
  DO UPDATE SET expires_at = consent_records.expires_at
  RETURNING id
),
page_row AS (
  INSERT INTO page_views (
    event_id, session_id, path, referrer, user_agent, browser_name,
    os_name, device_type, in_app_browser, detection_confidence,
    traffic_class, traffic_confidence, language, timezone, screen_width,
    screen_height, viewed_at, expires_at
  )
  SELECT
    $36::uuid, id, $37, $38, $3, $4, $6, $8, $11, $12::jsonb,
    $33, $34, $39, $40, $41, $42, NOW(), NOW() + INTERVAL '90 days'
  FROM session_row
  ON CONFLICT (event_id) DO UPDATE
    SET event_id = EXCLUDED.event_id
    WHERE page_views.session_id = EXCLUDED.session_id
  RETURNING id
)
SELECT session_row.id AS session_id, page_row.id AS page_view_id
FROM session_row CROSS JOIN page_row CROSS JOIN consent_row
`;

function confidenceDetails(detection: DetectionResult) {
  return {
    browser: { score: detection.browser.confidence, source: detection.browser.source },
    os: { score: detection.os.confidence, source: detection.os.source },
    device: { score: detection.device.confidence, source: detection.device.source },
    inAppBrowser: {
      score: detection.inAppBrowser.confidence,
      source: detection.inAppBrowser.source,
    },
    traffic: {
      score: detection.traffic.confidence,
      reason: detection.traffic.reason,
    },
  };
}

function networkParameters(
  intelligence: IpIntelligence,
): Array<string | number | boolean | null> {
  return [
    intelligence.country,
    intelligence.countryCode,
    intelligence.region,
    intelligence.city,
    intelligence.latitude,
    intelligence.longitude,
    intelligence.isp,
    intelligence.organization,
    intelligence.asn,
    intelligence.domain,
    intelligence.proxy,
    intelligence.vpn,
    intelligence.tor,
    intelligence.hosting,
    intelligence.providerStatus,
  ];
}

function sessionParameters(
  input: PersistVisitInput,
): Array<string | number | boolean | null> {
  const { detection, intelligence, payload } = input;
  return [
    input.sessionTokenHash,
    input.ipAddress,
    input.userAgent,
    detection.browser.name,
    detection.browser.version,
    detection.os.name,
    detection.os.version,
    detection.device.type,
    detection.device.vendor,
    detection.device.model,
    detection.inAppBrowser.name,
    JSON.stringify(confidenceDetails(detection)),
    JSON.stringify(payload.clientHints ?? {}),
    payload.language,
    payload.timezone,
    payload.screenWidth,
    payload.screenHeight,
    ...networkParameters(intelligence),
    detection.traffic.classification,
    detection.traffic.confidence,
    detection.traffic.reason,
  ];
}

function pageViewParameters(
  input: PersistVisitInput,
): Array<string | number | boolean | null> {
  const { payload } = input;
  return [
    payload.eventId,
    payload.path,
    payload.referrer,
    payload.language,
    payload.timezone,
    payload.screenWidth,
    payload.screenHeight,
  ];
}

function visitParameters(
  input: PersistVisitInput,
): Array<string | number | boolean | null> {
  return [...sessionParameters(input), ...pageViewParameters(input)];
}

type PersistedVisitRow = {
  session_id: string;
  page_view_id: string;
};

export async function persistVisit(input: PersistVisitInput): Promise<void> {
  const rows = (await input.sql.query(
    SAVE_VISIT_QUERY,
    visitParameters(input),
  )) as PersistedVisitRow[];
  if (rows.length === 0) throw new Error("The visit record could not be saved.");
}
