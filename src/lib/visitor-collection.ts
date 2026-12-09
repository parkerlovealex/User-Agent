import type { NextRequest } from "next/server";
import type { CollectionPayload, CollectionResponse } from "./collection-types";
import { getDatabase } from "./database";
import { mergeClientHints } from "./client-hints";
import { getHeaderIntelligence, getIpIntelligence } from "./ip-intelligence";
import { readCheckerDiagnostics } from "./checker-diagnostics";
import { allowCollectionRequest } from "./rate-limit";
import {
  getClientIp,
  hashSessionToken,
  isValidSessionToken,
  SESSION_COOKIE_NAME,
} from "./request-security";
import { detectClient } from "./user-agent-detection";
import { persistVisit } from "./visitor-persistence";

export class CollectionError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "CollectionError";
  }
}

export type CollectedVisit = {
  sessionToken: string;
  result: CollectionResponse;
};

function buildLocation(
  intelligence: Awaited<ReturnType<typeof getIpIntelligence>>,
): CollectionResponse["location"] {
  return {
    country: intelligence.country,
    countryCode: intelligence.countryCode,
    region: intelligence.region,
    city: intelligence.city,
    latitude: intelligence.latitude,
    longitude: intelligence.longitude,
  };
}

function buildNetwork(
  intelligence: Awaited<ReturnType<typeof getIpIntelligence>>,
): CollectionResponse["network"] {
  return {
    isp: intelligence.isp,
    organization: intelligence.organization,
    asn: intelligence.asn,
    domain: intelligence.domain,
    proxy: intelligence.proxy,
    vpn: intelligence.vpn,
    tor: intelligence.tor,
    hosting: intelligence.hosting,
    providerStatus: intelligence.providerStatus,
  };
}

async function buildResponse(
  ipAddress: string | null,
  userAgent: string,
  payload: CollectionPayload,
  detection: ReturnType<typeof detectClient>,
  intelligence: Awaited<ReturnType<typeof getIpIntelligence>>,
  headers: Headers,
  recorded: boolean,
): Promise<CollectionResponse> {
  return {
    recordingStatus: recorded ? "confirmed" : "unconfirmed",
    diagnostics: await readCheckerDiagnostics(
      ipAddress,
      headers,
      payload.clientHints,
      recorded,
    ),
    ipAddress,
    userAgent,
    language: payload.language,
    timezone: payload.timezone,
    screenWidth: payload.screenWidth,
    screenHeight: payload.screenHeight,
    browser: detection.browser,
    os: detection.os,
    device: detection.device,
    inAppBrowser: detection.inAppBrowser,
    traffic: detection.traffic,
    confidence: detection.confidence,
    location: buildLocation(intelligence),
    network: buildNetwork(intelligence),
  };
}

function requireVisitorToken(request: NextRequest): string {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!isValidSessionToken(token)) {
    throw new CollectionError(403, "Consent is required before collection.");
  }
  return token;
}

export async function collectVisitor(
  request: NextRequest,
  payload: CollectionPayload,
): Promise<CollectedVisit> {
  const userAgent = request.headers.get("user-agent") ?? "";
  if (userAgent.length > 4096) {
    throw new CollectionError(400, "User-Agent header is too long.");
  }
  const sessionToken = requireVisitorToken(request);
  const sql = getDatabase();
  const ipAddress = getClientIp(request.headers);
  const allowed = await allowCollectionRequest(sql, ipAddress);
  if (!allowed) throw new CollectionError(429, "Too many requests. Try again shortly.");
  const clientHints = mergeClientHints(payload.clientHints, request.headers);
  const visitPayload = { ...payload, clientHints };
  const detection = detectClient(userAgent, clientHints, request.headers);
  const intelligence = await getIpIntelligence(sql, ipAddress, request.headers);

  await persistVisit({
    sql,
    sessionTokenHash: hashSessionToken(sessionToken),
    ipAddress,
    userAgent,
    payload: visitPayload,
    detection,
    intelligence,
  });

  return {
    sessionToken,
    result: await buildResponse(
      ipAddress,
      userAgent,
      visitPayload,
      detection,
      intelligence,
      request.headers,
      true,
    ),
  };
}

// Diagnostic fallback: never opens the database or contacts the IP provider.
export async function readUnrecordedVisit(
  request: NextRequest,
  payload: CollectionPayload,
): Promise<CollectionResponse> {
  const headers = request.headers;
  const ip = getClientIp(headers);
  const userAgent = (headers.get("user-agent") ?? "").slice(0, 4096);
  const clientHints = mergeClientHints(payload.clientHints, headers);
  return buildResponse(
    ip,
    userAgent,
    { ...payload, clientHints },
    detectClient(userAgent, clientHints, headers),
    getHeaderIntelligence(headers),
    headers,
    false,
  );
}
