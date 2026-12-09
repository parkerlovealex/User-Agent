import type { AdminRecord } from "./admin-data";

export function protectCsvValue(value: string | number | boolean | null): string {
  const text = value === null ? "" : String(value);
  const dangerous =
    /^[\u0000-\u0020\uFEFF]*[=+\-@＝＋－＠]/.test(text) || /^[\t\r\n]/.test(text);
  const guarded = dangerous ? `'${text}` : text;
  return `"${guarded.replaceAll('"', '""')}"`;
}

function jsonValue(value: unknown): string {
  return value === null || value === undefined ? "" : (JSON.stringify(value) ?? "");
}

function identityCells(record: AdminRecord) {
  return [
    record.id,
    record.ipAddress,
    record.userAgent,
    record.browserName,
    record.browserVersion,
    record.osName,
    record.osVersion,
    record.deviceType,
    record.deviceVendor,
    record.deviceModel,
    record.inAppBrowser,
  ];
}

function locationCells(record: AdminRecord) {
  return [
    record.country,
    record.countryCode,
    record.region,
    record.city,
    record.latitude,
    record.longitude,
    record.isp,
    record.organization,
    record.asn,
    record.networkDomain,
    record.proxy,
    record.vpn,
    record.tor,
    record.hosting,
    record.networkProviderStatus,
  ];
}

function contextCells(record: AdminRecord) {
  return [
    record.trafficClass,
    record.trafficConfidence,
    record.trafficReason,
    record.language,
    record.timezone,
    record.screenWidth,
    record.screenHeight,
    record.consentVersion,
    record.consentedAt,
  ];
}

function historyCells(record: AdminRecord) {
  return [
    record.firstSeen,
    record.lastSeen,
    record.updatedAt,
    record.expiresAt,
    record.pageViewCount,
    jsonValue(record.pageViews),
    jsonValue(record.detectionConfidence),
    jsonValue(record.clientHints),
  ];
}

function recordCells(record: AdminRecord): Array<string | number | boolean | null> {
  return [
    ...identityCells(record),
    ...locationCells(record),
    ...contextCells(record),
    ...historyCells(record),
  ];
}

const HEADERS = [
  "Session ID",
  "IP address",
  "User-Agent",
  "Browser",
  "Browser version",
  "Operating system",
  "OS version",
  "Device type",
  "Device vendor",
  "Device model",
  "In-app browser",
  "Country",
  "Country code",
  "Region",
  "City",
  "Latitude",
  "Longitude",
  "ISP",
  "Organization",
  "ASN",
  "Network domain",
  "Proxy",
  "VPN",
  "Tor",
  "Hosting",
  "Provider status",
  "Traffic class",
  "Traffic confidence",
  "Traffic reason",
  "Language",
  "Timezone",
  "Screen width",
  "Screen height",
  "Consent version",
  "Consent accepted at",
  "First seen",
  "Last seen",
  "Last updated",
  "Retention expiry",
  "Page-view count",
  "Page-view history (JSON)",
  "Detection confidence",
  "Client Hints",
];

export function buildVisitorCsv(records: AdminRecord[]): string {
  const rows = [
    HEADERS.map(protectCsvValue).join(","),
    ...records.map((record) => recordCells(record).map(protectCsvValue).join(",")),
  ];
  return `\uFEFF${rows.join("\r\n")}\r\n`;
}
