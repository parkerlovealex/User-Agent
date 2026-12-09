import type {
  ClientHintBrand,
  ClientHints,
  CollectionPayload,
} from "./collection-types";

import { isPublicPagePath } from "./public-paths";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedText(value: unknown, limit: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return cleaned ? cleaned.slice(0, limit) : null;
}

function dimension(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  return value >= 0 && value <= 10000 ? value : null;
}

function validDimensionInput(value: unknown): boolean {
  return value === null || value === undefined || dimension(value) !== null;
}

function normalizePath(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 512) return null;
  const path = boundedText(value, 512);
  if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
  if (path.includes("\\") || path.includes("?") || path.includes("#")) return null;
  return isPublicPagePath(path) ? path : null;
}

function normalizeReferrer(value: unknown, request: Request): string | null {
  const referrer = boundedText(value, 2048);
  if (!referrer) return null;

  try {
    const url = new URL(referrer);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.host === request.headers.get("host")) {
      return isPublicPagePath(url.pathname) ? `${url.origin}${url.pathname}` : null;
    }
    return url.origin.slice(0, 2048);
  } catch {
    return null;
  }
}

function sanitizeBrands(value: unknown): ClientHintBrand[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 8).flatMap((item) => {
    if (!isRecord(item)) return [];
    const brand = boundedText(item.brand, 64);
    const version = boundedText(item.version, 32);
    return brand && version ? [{ brand, version }] : [];
  });
}

function sanitizeClientHints(value: unknown): ClientHints | null {
  if (!isRecord(value)) return null;

  return {
    brands: sanitizeBrands(value.brands),
    fullVersionList: sanitizeBrands(value.fullVersionList),
    mobile: typeof value.mobile === "boolean" ? value.mobile : null,
    platform: boundedText(value.platform, 64),
    architecture: boundedText(value.architecture, 32),
    bitness: boundedText(value.bitness, 8),
    model: boundedText(value.model, 100),
    platformVersion: boundedText(value.platformVersion, 32),
    wow64: typeof value.wow64 === "boolean" ? value.wow64 : null,
  };
}

async function readLimitedBody(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    totalBytes += value.byteLength;
    if (totalBytes > 12000) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

function hasAllowedKeys(parsed: Record<string, unknown>): boolean {
  const allowed = new Set([
    "eventId",
    "path",
    "referrer",
    "language",
    "timezone",
    "screenWidth",
    "screenHeight",
    "clientHints",
    "honeypot",
  ]);
  return Object.keys(parsed).every((key) => allowed.has(key));
}

function buildCollectionPayload(
  parsed: Record<string, unknown>,
  request: Request,
): CollectionPayload | null {
  if (typeof parsed.honeypot !== "string" || parsed.honeypot.length > 0) return null;
  if (!validDimensionInput(parsed.screenWidth)) return null;
  if (!validDimensionInput(parsed.screenHeight)) return null;

  const eventId = parsed.eventId;
  const path = normalizePath(parsed.path);
  if (
    typeof eventId !== "string" ||
    eventId.length !== 36 ||
    !UUID_PATTERN.test(eventId) ||
    !path
  ) {
    return null;
  }

  return {
    eventId,
    path,
    referrer: normalizeReferrer(parsed.referrer, request),
    language: boundedText(parsed.language, 35),
    timezone: boundedText(parsed.timezone, 80),
    screenWidth: dimension(parsed.screenWidth),
    screenHeight: dimension(parsed.screenHeight),
    clientHints: sanitizeClientHints(parsed.clientHints),
  };
}

export async function parseCollectionPayload(
  request: Request,
): Promise<CollectionPayload | null> {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 12000) return null;

  const rawBody = await readLimitedBody(request);
  if (!rawBody) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || !hasAllowedKeys(parsed)) return null;
  return buildCollectionPayload(parsed, request);
}
