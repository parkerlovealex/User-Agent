import type { IpIntelligence } from "./collection-types";
import type { DatabaseClient } from "./database";
import { isPublicIp } from "./request-security";
import { allowProviderLookup } from "./rate-limit";
import { readBoundedJson } from "./tool-dns";

type IpWhoIsResponse = {
  success?: boolean;
  country?: string;
  country_code?: string;
  region?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  connection?: {
    asn?: number | string;
    org?: string;
    isp?: string;
    domain?: string;
  };
};

type CacheRow = Omit<IpIntelligence, "providerStatus"> & {
  lookup_status: "available" | "unavailable";
};

function emptyIntelligence(
  providerStatus: IpIntelligence["providerStatus"],
): IpIntelligence {
  return {
    country: null,
    countryCode: null,
    region: null,
    city: null,
    latitude: null,
    longitude: null,
    isp: null,
    organization: null,
    asn: null,
    domain: null,
    proxy: null,
    vpn: null,
    tor: null,
    hosting: null,
    providerStatus,
  };
}

function textValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 160) : null;
}

function coordinate(value: unknown, limit: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit
    ? value
    : null;
}

function countryCode(value: unknown): string | null {
  return typeof value === "string" && /^[A-Z]{2}$/i.test(value)
    ? value.toUpperCase()
    : null;
}

function readVercelGeo(headers: Headers): Partial<IpIntelligence> {
  if (process.env.VERCEL !== "1") return {};
  return {
    countryCode: countryCode(headers.get("x-vercel-ip-country")),
    region: textValue(headers.get("x-vercel-ip-country-region")),
    city: decodeHeader(headers.get("x-vercel-ip-city")),
    latitude: numericHeader(headers.get("x-vercel-ip-latitude"), 90),
    longitude: numericHeader(headers.get("x-vercel-ip-longitude"), 180),
  };
}

function numericHeader(value: string | null, limit: number): number | null {
  return value?.trim() ? coordinate(Number(value), limit) : null;
}

function decodeHeader(value: string | null): string | null {
  if (!value) return null;
  try {
    return decodeURIComponent(value).slice(0, 160);
  } catch {
    return value.slice(0, 160);
  }
}

async function readCache(
  sql: DatabaseClient,
  ipAddress: string,
): Promise<IpIntelligence | null> {
  const rows = (await sql`
    SELECT country, country_code AS "countryCode", region, city, latitude,
      longitude, isp, organization, asn, domain, proxy, vpn, tor, hosting,
      lookup_status
    FROM ip_intelligence_cache
    WHERE ip_address = ${ipAddress}::inet AND expires_at > NOW()
    LIMIT 1
  `) as CacheRow[];
  const row = rows[0];
  if (!row) return null;
  const { lookup_status, ...fields } = row;
  return {
    ...fields,
    proxy: null,
    vpn: null,
    tor: null,
    hosting: null,
    providerStatus: lookup_status,
  };
}

async function fetchIpWhoIs(ipAddress: string): Promise<IpIntelligence> {
  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ipAddress)}`, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(2500),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return emptyIntelligence("unavailable");

    const data = (await readBoundedJson(response, 65536)) as IpWhoIsResponse;
    if (data.success !== true) return emptyIntelligence("unavailable");

    return {
      country: textValue(data.country),
      countryCode: countryCode(data.country_code),
      region: textValue(data.region),
      city: textValue(data.city),
      latitude: coordinate(data.latitude, 90),
      longitude: coordinate(data.longitude, 180),
      isp: textValue(data.connection?.isp),
      organization: textValue(data.connection?.org),
      asn: data.connection?.asn === undefined ? null : String(data.connection.asn),
      domain: textValue(data.connection?.domain),
      proxy: null,
      vpn: null,
      tor: null,
      hosting: null,
      providerStatus: "available",
    };
  } catch {
    return emptyIntelligence("unavailable");
  }
}

async function writeCache(
  sql: DatabaseClient,
  ipAddress: string,
  data: IpIntelligence,
): Promise<void> {
  const cacheMinutes = data.providerStatus === "available" ? 1440 : 15;
  await sql`
    INSERT INTO ip_intelligence_cache (
      ip_address, country, country_code, region, city, latitude, longitude,
      isp, organization, asn, domain, proxy, vpn, tor, hosting, lookup_status,
      fetched_at, expires_at
    )
    VALUES (
      ${ipAddress}::inet, ${data.country}, ${data.countryCode}, ${data.region},
      ${data.city}, ${data.latitude}, ${data.longitude}, ${data.isp},
      ${data.organization}, ${data.asn}, ${data.domain}, ${data.proxy},
      ${data.vpn}, ${data.tor}, ${data.hosting}, ${data.providerStatus},
      NOW(), NOW() + (${cacheMinutes} * INTERVAL '1 minute')
    )
    ON CONFLICT (ip_address) DO UPDATE SET
      country = EXCLUDED.country,
      country_code = EXCLUDED.country_code,
      region = EXCLUDED.region,
      city = EXCLUDED.city,
      latitude = EXCLUDED.latitude,
      longitude = EXCLUDED.longitude,
      isp = EXCLUDED.isp,
      organization = EXCLUDED.organization,
      asn = EXCLUDED.asn,
      domain = EXCLUDED.domain,
      proxy = EXCLUDED.proxy,
      vpn = EXCLUDED.vpn,
      tor = EXCLUDED.tor,
      hosting = EXCLUDED.hosting,
      lookup_status = EXCLUDED.lookup_status,
      fetched_at = NOW(),
      expires_at = EXCLUDED.expires_at
  `;
}

function mergeGeo(
  provider: IpIntelligence,
  vercel: Partial<IpIntelligence>,
): IpIntelligence {
  return {
    ...provider,
    countryCode: vercel.countryCode ?? provider.countryCode,
    region: vercel.region ?? provider.region,
    city: vercel.city ?? provider.city,
    latitude: vercel.latitude ?? provider.latitude,
    longitude: vercel.longitude ?? provider.longitude,
  };
}

export function getHeaderIntelligence(headers: Headers): IpIntelligence {
  return mergeGeo(emptyIntelligence("not_requested"), readVercelGeo(headers));
}

export async function getIpIntelligence(
  sql: DatabaseClient,
  ipAddress: string | null,
  headers: Headers,
): Promise<IpIntelligence> {
  const vercelGeo = readVercelGeo(headers);
  if (
    process.env.IP_ENRICHMENT_ENABLED !== "1" ||
    !ipAddress ||
    !isPublicIp(ipAddress)
  ) {
    return mergeGeo(emptyIntelligence("not_requested"), vercelGeo);
  }

  const cached = await readCache(sql, ipAddress);
  if (cached) return mergeGeo(cached, vercelGeo);

  const providerAllowed = await allowProviderLookup(sql);
  const provider = providerAllowed
    ? await fetchIpWhoIs(ipAddress)
    : emptyIntelligence("unavailable");
  if (providerAllowed) await writeCache(sql, ipAddress, provider);
  return mergeGeo(provider, vercelGeo);
}
