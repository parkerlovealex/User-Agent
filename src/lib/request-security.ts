import { createHmac } from "node:crypto";
import { isIP } from "node:net";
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
  const fetchSite = request.headers.get("sec-fetch-site");
  const accepted =
    Boolean(origin && expectedOrigin && isSerializedOrigin(origin)) &&
    origin === expectedOrigin &&
    (!fetchSite || fetchSite === "same-origin");

  if (!accepted && process.env.SMARTLINK_TEST_MODE === "1") {
    process.stderr.write(
      `[smartlink-test-origin-rejected] ${JSON.stringify({
        url: request.url,
        host: request.headers.get("host"),
        origin,
        expectedOrigin,
        fetchSite,
        forwardedProtocol: request.headers.get("x-forwarded-proto"),
      })}\n`,
    );
  }
  return accepted;
}
export function getClientIp(headers: Headers): string | null {
  if (process.env.VERCEL !== "1") return null;
  const candidate = headers.get("x-vercel-forwarded-for")?.trim();
  if (!candidate || isIP(candidate) === 0) return null;
  return candidate.toLowerCase();
}

export function hashRateLimitKey(value: string): string {
  return createHmac("sha256", requiredSecret("RATE_LIMIT_SECRET"))
    .update(value)
    .digest("hex");
}

export function requiredSecret(name: string): string {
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
