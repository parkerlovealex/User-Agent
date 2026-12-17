import { lookup as resolveDns } from "node:dns/promises";
import { isIP } from "node:net";
import * as http from "node:http";
import * as https from "node:https";
import * as tls from "node:tls";

export type PublicTarget = {
  url: URL;
  addresses: Array<{ address: string; family: number }>;
};

export type RemoteHop = {
  url: string;
  status: number;
  location: string | null;
  contentType: string | null;
};

export type RemoteResult = {
  initialUrl: string;
  finalUrl: string;
  status: number;
  redirects: RemoteHop[];
  contentType: string | null;
  durationMs: number;
  body: Buffer;
  retryAfter: string | null;
  etag: string | null;
  lastModified: string | null;
};

const MAX_URL_LENGTH = 2_048;
const MAX_RESPONSE_BYTES = 512 * 1024;
const REQUEST_TIMEOUT_MS = 5_000;
const MAX_TOTAL_DURATION_MS = 12_000;
const MAX_REDIRECTS = 5;

function ipv4Number(address: string): number | null {
  if (isIP(address) !== 4) return null;
  const parts = address.split(".").map(Number);
  return (
    (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0
  );
}

function inV4Range(value: number, base: string, bits: number): boolean {
  const start = ipv4Number(base);
  if (start === null) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (value & mask) === (start & mask);
}

export function isPublicIpv4(address: string): boolean {
  const value = ipv4Number(address);
  if (value === null) return false;
  const blocked: Array<[string, number]> = [
    ["0.0.0.0", 8],
    ["10.0.0.0", 8],
    ["100.64.0.0", 10],
    ["127.0.0.0", 8],
    ["169.254.0.0", 16],
    ["172.16.0.0", 12],
    ["192.0.0.0", 24],
    ["192.0.2.0", 24],
    ["192.88.99.0", 24],
    ["192.168.0.0", 16],
    ["198.18.0.0", 15],
    ["198.51.100.0", 24],
    ["203.0.113.0", 24],
    ["224.0.0.0", 4],
    ["240.0.0.0", 4],
  ];
  return !blocked.some(([base, bits]) => inV4Range(value, base, bits));
}

function ipv6Number(address: string): bigint | null {
  if (isIP(address) !== 6) return null;
  const normalized = address.toLowerCase().split("%")[0];
  let source = normalized;
  if (source.includes(".")) {
    const lastColon = source.lastIndexOf(":");
    const v4 = ipv4Number(source.slice(lastColon + 1));
    if (v4 === null) return null;
    source = `${source.slice(0, lastColon)}:${((v4 >>> 16) & 0xffff).toString(16)}:${(v4 & 0xffff).toString(16)}`;
  }
  const halves = source.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1))
    return null;
  const groups = [...left, ...Array.from({ length: missing }, () => "0"), ...right];
  if (groups.length !== 8 || groups.some((part) => !/^[0-9a-f]{1,4}$/.test(part)))
    return null;
  return groups.reduce((acc, part) => (acc << 16n) | BigInt(`0x${part}`), 0n);
}

export function isPublicIpv6(address: string): boolean {
  const value = ipv6Number(address);
  if (value === null) return false;
  // Conservative global-unicast-only policy: 2000::/3.
  if (value >> 125n !== 1n) return false;
  const inRange = (base: string, bits: number) => {
    const start = ipv6Number(base);
    if (start === null) return false;
    const mask = ((1n << BigInt(bits)) - 1n) << BigInt(128 - bits);
    return (value & mask) === (start & mask);
  };
  return ![
    ["2001:db8::", 32],
    ["2001::", 23],
    ["2002::", 16],
    ["3fff::", 20],
  ].some(([base, bits]) => inRange(String(base), Number(bits)));
}

export function isPublicIpAddress(address: string): boolean {
  const family = isIP(address);
  return family === 4
    ? isPublicIpv4(address)
    : family === 6
      ? isPublicIpv6(address)
      : false;
}

function normalizedHostname(hostname: string): string {
  return hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase();
}

export function parsePublicHttpUrl(input: string): URL {
  if (
    typeof input !== "string" ||
    input.length === 0 ||
    input.length > MAX_URL_LENGTH
  ) {
    throw new Error("Enter a URL of 2,048 characters or fewer.");
  }
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error("Enter a valid absolute HTTP or HTTPS URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS URLs are supported.");
  }
  if (url.username || url.password)
    throw new Error("URLs containing embedded credentials are not allowed.");
  if (
    url.port &&
    !(
      (url.protocol === "http:" && url.port === "80") ||
      (url.protocol === "https:" && url.port === "443")
    )
  ) {
    throw new Error("Only standard HTTP (80) and HTTPS (443) ports are allowed.");
  }
  const host = normalizedHostname(url.hostname);
  if (
    !host ||
    !host.includes(".") ||
    host === "localhost" ||
    /\.(localhost|local|internal|home|test|invalid|example)$/.test(host)
  ) {
    throw new Error("Local and reserved hostnames are not allowed.");
  }
  const family = isIP(host);
  if (family && !isPublicIpAddress(host))
    throw new Error("Private, reserved and non-global IP addresses are not allowed.");
  url.hash = "";
  return url;
}

export function validateResolvedAddresses(
  addresses: Array<{ address: string; family: number }>,
) {
  if (
    !addresses.length ||
    addresses.length > 32 ||
    addresses.some((item) => !isPublicIpAddress(item.address))
  ) {
    throw new Error(
      "The hostname resolves to a private, reserved or unsupported address.",
    );
  }
  return addresses;
}

export function parseRedirectTarget(current: URL, location: string): URL {
  if (typeof location !== "string" || !location || location.length > MAX_URL_LENGTH) {
    throw new Error("The remote server returned an invalid redirect target.");
  }
  let next: URL;
  try {
    next = new URL(location, current);
  } catch {
    throw new Error("The remote server returned an invalid redirect target.");
  }
  return parsePublicHttpUrl(next.href);
}

export function advanceRedirect(
  current: URL,
  location: string,
  hop: number,
  maxRedirects: number,
): URL {
  if (hop >= maxRedirects) throw new Error("The URL exceeded the redirect-hop limit.");
  return parseRedirectTarget(current, location);
}

export function robotsAllows(
  robotsText: string,
  pathname: string,
  userAgent = "CPA-Smartlink-LinkTools",
): boolean {
  const lines = robotsText
    .split(/\r?\n/)
    .map((line) => line.split("#", 1)[0].trim())
    .filter(Boolean);
  const groups: Array<{
    agents: string[];
    rules: Array<{ allow: boolean; path: string }>;
  }> = [];
  let current: {
    agents: string[];
    rules: Array<{ allow: boolean; path: string }>;
  } | null = null;
  for (const line of lines) {
    const colon = line.indexOf(":");
    if (colon < 1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!current || current.rules.length) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && current && value) {
      current.rules.push({ allow: key === "allow", path: value });
    }
  }
  const agent = userAgent.toLowerCase();
  const relevant = groups.filter((group) =>
    group.agents.some((name) => name === "*" || (name && agent.includes(name))),
  );
  const rules = relevant.flatMap((group) => group.rules);
  const matches = rules
    .map((rule) => {
      const anchored = rule.path.endsWith("$");
      const raw = anchored ? rule.path.slice(0, -1) : rule.path;
      const regexSpecial = new Set([
        ".",
        "+",
        "?",
        "^",
        "$",
        "{",
        "}",
        "(",
        ")",
        "|",
        "[",
        "]",
        "\\",
      ]);
      const pattern = raw
        .split("*")
        .map((part) =>
          [...part]
            .map((character) =>
              regexSpecial.has(character) ? `\\${character}` : character,
            )
            .join(""),
        )
        .join(".*");
      const regex = new RegExp(`^${pattern}${anchored ? "$" : ".*"}`);
      const specificity = raw.split("*").join("").length;
      return { ...rule, specificity, matches: regex.test(pathname) };
    })
    .filter((rule) => rule.matches)
    .sort((a, b) => b.specificity - a.specificity);
  if (!matches.length) return true;
  const longest = matches.filter((rule) => rule.specificity === matches[0].specificity);
  return longest.some((rule) => rule.allow);
}

export function robotsCrawlDelaySeconds(
  robotsText: string,
  userAgent = "CPA-Smartlink-LinkTools",
): number {
  const lines = robotsText
    .split(/\r?\n/)
    .map((line) => line.split("#", 1)[0].trim())
    .filter(Boolean);
  const groups: Array<{
    agents: string[];
    crawlDelays: number[];
    hasDirectives: boolean;
  }> = [];
  let current: {
    agents: string[];
    crawlDelays: number[];
    hasDirectives: boolean;
  } | null = null;
  for (const line of lines) {
    const colon = line.indexOf(":");
    if (colon < 1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!current || current.hasDirectives) {
        current = { agents: [], crawlDelays: [], hasDirectives: false };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if (current && key === "crawl-delay") {
      const delay = Number(value);
      if (Number.isFinite(delay) && delay >= 0) {
        current.crawlDelays.push(Math.min(3600, Math.ceil(delay)));
      }
      current.hasDirectives = true;
    } else if (current && (key === "allow" || key === "disallow")) {
      current.hasDirectives = true;
    }
  }
  const agent = userAgent.toLowerCase();
  const relevant = groups.filter((group) =>
    group.agents.some((name) => name === "*" || (name && agent.includes(name))),
  );
  return Math.max(0, ...relevant.flatMap((group) => group.crawlDelays));
}

export async function resolvePublicTarget(input: string): Promise<PublicTarget> {
  const url = parsePublicHttpUrl(input);
  const hostname = normalizedHostname(url.hostname);
  const family = isIP(hostname);
  let addresses: Array<{ address: string; family: number }>;
  if (family) {
    addresses = [{ address: hostname, family }];
  } else {
    let resolved: Array<{ address: string; family: number }>;
    try {
      resolved = await resolveDns(hostname, { all: true, verbatim: true });
    } catch {
      throw new Error("The public hostname could not be resolved.");
    }
    addresses = validateResolvedAddresses(resolved);
  }
  return { url, addresses };
}

export function createPinnedLookup(
  addresses: Array<{ address: string; family: number }>,
) {
  return ((
    _hostname: string,
    options: unknown,
    callback: (...args: unknown[]) => void,
  ) => {
    const all =
      typeof options === "object" &&
      options !== null &&
      "all" in options &&
      Boolean((options as { all?: boolean }).all);
    if (all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  }) as never;
}

function requestOnce(
  target: PublicTarget,
  maxBytes: number,
  timeoutMs: number,
  requestOptions: {
    userAgent?: string;
    accept?: string;
    etag?: string | null;
    lastModified?: string | null;
  },
): Promise<{
  status: number;
  location: string | null;
  contentType: string | null;
  body: Buffer;
  retryAfter: string | null;
  etag: string | null;
  lastModified: string | null;
}> {
  return new Promise((resolve, reject) => {
    const { url, addresses } = target;
    const client = url.protocol === "https:" ? https : http;
    const request = client.request(
      {
        protocol: url.protocol,
        hostname: normalizedHostname(url.hostname),
        port: url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80,
        method: "GET",
        path: `${url.pathname}${url.search}`,
        headers: {
          Accept:
            requestOptions.accept ??
            "application/json,text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.1",
          "User-Agent": requestOptions.userAgent ?? "CPA-Smartlink-LinkTools/2.4.0",
          "Accept-Encoding": "identity",
          ...(requestOptions.etag ? { "If-None-Match": requestOptions.etag } : {}),
          ...(requestOptions.lastModified
            ? { "If-Modified-Since": requestOptions.lastModified }
            : {}),
          Connection: "close",
        },
        lookup: createPinnedLookup(addresses),
        timeout: timeoutMs,
        maxHeaderSize: 16 * 1024,
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const locationValue = response.headers.location;
        const location =
          typeof locationValue === "string" && locationValue.length <= MAX_URL_LENGTH
            ? locationValue
            : null;
        const contentType =
          typeof response.headers["content-type"] === "string"
            ? response.headers["content-type"].slice(0, 160)
            : null;
        const retryAfter =
          typeof response.headers["retry-after"] === "string"
            ? response.headers["retry-after"].slice(0, 120)
            : null;
        const etag =
          typeof response.headers.etag === "string"
            ? response.headers.etag.slice(0, 500)
            : null;
        const lastModified =
          typeof response.headers["last-modified"] === "string"
            ? response.headers["last-modified"].slice(0, 200)
            : null;
        if ([301, 302, 303, 307, 308].includes(status) && location) {
          response.destroy();
          resolve({
            status,
            location,
            contentType,
            body: Buffer.alloc(0),
            retryAfter,
            etag,
            lastModified,
          });
          return;
        }
        const contentLength = Number(response.headers["content-length"] ?? 0);
        if (Number.isFinite(contentLength) && contentLength > maxBytes) {
          response.destroy(new Error("The remote response exceeded the size limit."));
          reject(new Error("The remote response exceeded the size limit."));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer | string) => {
          const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          size += data.length;
          if (size > maxBytes) {
            response.destroy(new Error("The remote response exceeded the size limit."));
            request.destroy(new Error("The remote response exceeded the size limit."));
            return;
          }
          chunks.push(data);
        });
        response.on("end", () =>
          resolve({
            status,
            location,
            contentType,
            body: Buffer.concat(chunks),
            retryAfter,
            etag,
            lastModified,
          }),
        );
        response.on("error", reject);
      },
    );
    request.on("timeout", () =>
      request.destroy(new Error("The remote request timed out.")),
    );
    request.on("error", reject);
    request.end();
  });
}

export async function fetchPublicUrl(
  input: string,
  options: {
    maxRedirects?: number;
    maxBytes?: number;
    maxTotalDurationMs?: number;
    beforeHop?: (url: URL) => Promise<unknown>;
    userAgent?: string;
    accept?: string;
    etag?: string | null;
    lastModified?: string | null;
  } = {},
): Promise<RemoteResult> {
  const maxRedirects = Math.min(
    Math.max(options.maxRedirects ?? MAX_REDIRECTS, 0),
    MAX_REDIRECTS,
  );
  const maxBytes = Math.min(
    Math.max(options.maxBytes ?? MAX_RESPONSE_BYTES, 1),
    MAX_RESPONSE_BYTES,
  );
  const maxTotalDurationMs = Math.min(
    Math.max(options.maxTotalDurationMs ?? MAX_TOTAL_DURATION_MS, 1),
    MAX_TOTAL_DURATION_MS,
  );
  let current = parsePublicHttpUrl(input);
  const initialUrl = current.href;
  const startedAt = Date.now();
  const redirects: RemoteHop[] = [];
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (Date.now() - startedAt >= maxTotalDurationMs)
      throw new Error("The remote inspection exceeded its total time limit.");
    if (options.beforeHop) await options.beforeHop(current);
    const target = await resolvePublicTarget(current.href);
    const remainingMs = maxTotalDurationMs - (Date.now() - startedAt);
    if (remainingMs <= 0)
      throw new Error("The remote inspection exceeded its total time limit.");
    const result = await requestOnce(
      target,
      maxBytes,
      Math.min(REQUEST_TIMEOUT_MS, remainingMs),
      options,
    );
    redirects.push({
      url: current.href,
      status: result.status,
      location: result.location,
      contentType: result.contentType,
    });
    if (![301, 302, 303, 307, 308].includes(result.status) || !result.location) {
      return {
        initialUrl,
        finalUrl: current.href,
        status: result.status,
        redirects,
        contentType: result.contentType,
        durationMs: Date.now() - startedAt,
        body: result.body,
        retryAfter: result.retryAfter,
        etag: result.etag,
        lastModified: result.lastModified,
      };
    }
    // Every hop is parsed, DNS-resolved and pinned independently on the next iteration.
    current = advanceRedirect(current, result.location, hop, maxRedirects);
  }
  throw new Error("The URL exceeded the redirect-hop limit.");
}

function decodeEntityCodePoint(value: string, radix: number): string {
  const codePoint = parseInt(value, radix);
  if (
    !Number.isInteger(codePoint) ||
    codePoint < 0 ||
    codePoint > 0x10ffff ||
    (codePoint >= 0xd800 && codePoint <= 0xdfff)
  )
    return "�";
  return String.fromCodePoint(codePoint);
}

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, hex: string) =>
      decodeEntityCodePoint(hex, 16),
    )
    .replace(/&#([0-9]{1,7});/g, (_, decimal: string) =>
      decodeEntityCodePoint(decimal, 10),
    )
    .replace(/<[^>]*>/g, "")
    .trim()
    .slice(0, 1_000);
}

export function extractOpenGraph(html: string) {
  const find = (keys: string[]) => {
    for (const key of keys) {
      const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const tag = new RegExp(
        `<meta\\b(?=[^>]*(?:property|name)\\s*=\\s*["']${escaped}["'])[^>]*>`,
        "i",
      ).exec(html)?.[0];
      if (!tag) continue;
      const content = /\bcontent\s*=\s*(["'])(.*?)\1/i.exec(tag)?.[2];
      if (content) return decodeHtml(content);
    }
    return null;
  };
  const title =
    find(["og:title"]) ?? /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? null;
  return {
    title: title ? decodeHtml(title) : null,
    description: find(["og:description", "description"]),
    image: find(["og:image"]),
    siteName: find(["og:site_name"]),
    canonical:
      /<link\b(?=[^>]*rel\s*=\s*["']canonical["'])[^>]*href\s*=\s*(["'])(.*?)\1/i.exec(
        html,
      )?.[2] ?? null,
    twitterCard: find(["twitter:card"]),
    twitterTitle: find(["twitter:title"]),
    twitterDescription: find(["twitter:description"]),
    twitterImage: find(["twitter:image"]),
  };
}

export async function assertRobotsAllows(input: string) {
  const target = parsePublicHttpUrl(input);
  const robotsUrl = new URL("/robots.txt", target);
  const robots = await fetchPublicUrl(robotsUrl.href, {
    maxRedirects: 1,
    maxBytes: 64 * 1024,
    maxTotalDurationMs: 4_000,
  });
  if (robots.status === 404 || robots.status === 410) return true;
  if (robots.status === 401 || robots.status === 403) {
    throw new Error("The site does not permit remote inspection of this page.");
  }
  if (
    robots.status < 200 ||
    robots.status >= 300 ||
    !robots.contentType?.toLowerCase().includes("text/plain")
  ) {
    throw new Error(
      "The site's robots policy could not be verified; the preview was not fetched.",
    );
  }
  if (!robotsAllows(robots.body.toString("utf8"), target.pathname)) {
    throw new Error("The site's robots.txt policy disallows inspection of this path.");
  }
  return true;
}

export async function checkPublicCertificate(input: string) {
  const url = parsePublicHttpUrl(input);
  if (url.protocol !== "https:")
    throw new Error("Enter an HTTPS URL to inspect its TLS certificate.");
  const target = await resolvePublicTarget(url.href);
  return new Promise<{
    hostname: string;
    issuer: string | null;
    validFrom: string | null;
    validTo: string | null;
    hostnameMatch: boolean;
    chainAuthorized: boolean;
    authorizationError: string | null;
  }>((resolve, reject) => {
    const hostname = normalizedHostname(url.hostname);
    const socket = tls.connect({
      host: hostname,
      port: 443,
      servername: isIP(hostname) ? undefined : hostname,
      rejectUnauthorized: false,
      lookup: createPinnedLookup(target.addresses),
      timeout: REQUEST_TIMEOUT_MS,
    });
    socket.once("secureConnect", () => {
      const certificate = socket.getPeerCertificate();
      const identityError =
        certificate && Object.keys(certificate).length
          ? tls.checkServerIdentity(hostname, certificate)
          : new Error("No peer certificate was presented.");
      const result = {
        hostname,
        issuer: certificate?.issuer?.O ?? certificate?.issuer?.CN ?? null,
        validFrom: certificate?.valid_from ?? null,
        validTo: certificate?.valid_to ?? null,
        hostnameMatch: !identityError,
        chainAuthorized: socket.authorized,
        authorizationError: socket.authorizationError
          ? String(socket.authorizationError)
          : null,
      };
      socket.end();
      resolve(result);
    });
    socket.once("timeout", () =>
      socket.destroy(new Error("TLS connection timed out.")),
    );
    socket.once("error", reject);
  });
}

export const REMOTE_URL_LIMITS = {
  maxUrlLength: MAX_URL_LENGTH,
  maxRedirects: MAX_REDIRECTS,
  maxResponseBytes: MAX_RESPONSE_BYTES,
  timeoutMs: REQUEST_TIMEOUT_MS,
  maxTotalDurationMs: MAX_TOTAL_DURATION_MS,
} as const;
