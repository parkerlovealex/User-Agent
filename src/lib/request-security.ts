import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { formatAddress, parseAddress } from "./subnet";

export const CONSENT_COOKIE_NAME = "ua_consent";
export const CONSENT_SIGNATURE_COOKIE_NAME = "ua_consent_sig";
export const CONSENT_COOKIE_VALUE = "accepted.v1";
export const SESSION_COOKIE_NAME = "ua_session";
export const CONSENT_MAX_AGE = 30 * 24 * 60 * 60;
export const SESSION_MAX_AGE = 30 * 24 * 60 * 60;

function getEffectiveRequestOrigin(request: Request): string | null {
  const host = request.headers.get("host");
  if (!host) return null;

  try {
    const requestUrl = new URL(request.url);
    const forwardedProtocol =
      process.env.VERCEL === "1"
        ? request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
        : undefined;
    const protocol = forwardedProtocol
      ? `${forwardedProtocol.toLowerCase()}:`
      : requestUrl.protocol;
    const effectiveHost = host.trim();
    if (
      (protocol !== "http:" && protocol !== "https:") ||
      !effectiveHost ||
      effectiveHost.includes(",")
    ) {
      return null;
    }

    const expectedUrl = new URL(`${protocol}//${effectiveHost}`);
    if (
      expectedUrl.pathname !== "/" ||
      expectedUrl.search ||
      expectedUrl.hash ||
      expectedUrl.username ||
      expectedUrl.password
    ) {
      return null;
    }
    return expectedUrl.origin;
  } catch {
    return null;
  }
}

function isSerializedOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return parsed.origin === origin && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const expectedOrigin = getEffectiveRequestOrigin(request);
  if (!origin || !expectedOrigin || !isSerializedOrigin(origin)) return false;

  const fetchSite = request.headers.get("sec-fetch-site");
  return origin === expectedOrigin && (!fetchSite || fetchSite === "same-origin");
}
export function getClientIp(headers: Headers): string | null {
  if (process.env.VERCEL !== "1") return null;
  const candidate = headers.get("x-vercel-forwarded-for")?.trim();
  if (!candidate || isIP(candidate) === 0) return null;
  const address = parseAddress(candidate);
  return address ? formatAddress(address.value, address.version) : null;
}

export function isPublicIp(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isPublicIpv4(address);
  if (version === 6) return isPublicIpv6(address);
  return false;
}

function isPublicIpv4(address: string): boolean {
  const [a, b, c] = address.split(".").map(Number);
  if (a === undefined || b === undefined || c === undefined) return false;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b !== undefined && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 192 && b === 88 && c === 99) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

function isPublicIpv6(address: string): boolean {
  const parsed = parseAddress(address);
  if (!parsed || parsed.version !== 6) return false;
  const value = parsed.value;
  if (value >> 125n !== 1n) return false;
  // Exclude documentation, special-purpose and transitional allocations.
  return (
    value >> 105n !== 0x2001n << 7n &&
    value >> 96n !== 0x20010db8n &&
    value >> 112n !== 0x2002n &&
    value >> 108n !== 0x3fff0n
  );
}

export function createConsentSignature(sessionToken: string): string {
  const issuedAt = Math.floor(Date.now() / 1000);
  const signedValue = `consent:${CONSENT_COOKIE_VALUE}.${issuedAt}.${sessionToken}`;
  const signature = createHmac("sha256", requiredSecret("SESSION_SECRET"))
    .update(signedValue)
    .digest("base64url");
  return `${issuedAt}.${signature}`;
}

export function hasValidConsent(
  consentValue: string | undefined,
  signatureCookie: string | undefined,
  sessionToken: string | undefined,
): boolean {
  if (
    consentValue !== CONSENT_COOKIE_VALUE ||
    !signatureCookie ||
    !isValidSessionToken(sessionToken)
  )
    return false;
  const [issuedAtValue, suppliedValue, extra] = signatureCookie.split(".");
  if (
    extra ||
    !issuedAtValue ||
    !suppliedValue ||
    suppliedValue.length !== 43 ||
    !/^\d{10}$/.test(issuedAtValue)
  ) {
    return false;
  }

  const issuedAt = Number(issuedAtValue);
  const age = Math.floor(Date.now() / 1000) - issuedAt;
  if (age < -60 || age > CONSENT_MAX_AGE) return false;

  try {
    const signedValue = `consent:${CONSENT_COOKIE_VALUE}.${issuedAtValue}.${sessionToken}`;
    const expected = Buffer.from(
      createHmac("sha256", requiredSecret("SESSION_SECRET"))
        .update(signedValue)
        .digest("base64url"),
    );
    const supplied = Buffer.from(suppliedValue);
    if (expected.length !== supplied.length) return false;
    return timingSafeEqual(expected, supplied);
  } catch {
    return false;
  }
}

export function createSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function isValidSessionToken(value: string | undefined): value is string {
  return Boolean(value && /^[A-Za-z0-9_-]{43}$/.test(value));
}

export function hashSessionToken(token: string): string {
  return createHmac("sha256", requiredSecret("SESSION_SECRET"))
    .update(token)
    .digest("hex");
}

export function hashRateLimitKey(value: string): string {
  return createHmac("sha256", requiredSecret("RATE_LIMIT_SECRET"))
    .update(value)
    .digest("hex");
}

function requiredSecret(name: string): string {
  const secret = process.env[name];
  if (!secret || secret.length < 32) {
    throw new Error(`${name} must contain at least 32 characters.`);
  }
  return secret;
}

export function shouldUseSecureCookies(request: Request): boolean {
  const url = new URL(request.url);
  const localTest =
    process.env.PLAYWRIGHT_LOCAL_HTTP === "1" &&
    !process.env.VERCEL &&
    url.protocol === "http:" &&
    (url.hostname === "127.0.0.1" || url.hostname === "localhost");
  return (
    !localTest && (process.env.NODE_ENV === "production" || url.protocol === "https:")
  );
}
