import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpsRequest } from "node:https";
import { canonicalizeHttpsUrl } from "./app-link-detection.mjs";

export const KNOWN_SHORT_LINK_HOSTS = Object.freeze(
  new Set([
    "youtu.be",
    "vm.tiktok.com",
    "vt.tiktok.com",
    "fb.watch",
    "l.facebook.com",
    "l.instagram.com",
    "t.co",
    "bit.ly",
    "tinyurl.com",
    "buff.ly",
    "ow.ly",
    "is.gd",
    "cutt.ly",
    "rebrand.ly",
    "shorturl.at",
    "lnkd.in",
    "pin.it",
    "redd.it",
    "maps.app.goo.gl",
  ]),
);

function ipv4Number(address) {
  const parts = address.split(".").map(Number);
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  )
    return null;
  return parts.reduce((value, part) => value * 256 + part, 0);
}

function inIpv4Range(address, base, bits) {
  const ip = ipv4Number(address);
  const start = ipv4Number(base);
  if (ip === null || start === null) return true;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ip & mask) === (start & mask);
}

function ipv6ToBigInt(address) {
  let value = address.toLowerCase().split("%")[0];
  if (value.includes(".")) return null;
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if (missing < 0 || (halves.length === 1 && missing !== 0)) return null;
  const groups = [...left, ...Array(missing).fill("0"), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/u.test(group)))
    return null;
  return groups.reduce((result, group) => (result << 16n) | BigInt(`0x${group}`), 0n);
}

export function isPublicIpAddress(address) {
  const version = isIP(address);
  if (version === 4) {
    const blocked = [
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
    return !blocked.some(([base, bits]) => inIpv4Range(address, base, bits));
  }
  if (version === 6) {
    const value = ipv6ToBigInt(address);
    if (value === null) return false;
    const globalStart = 0x20000000000000000000000000000000n;
    const globalEnd = 0x3fffffffffffffffffffffffffffffffn;
    if (value < globalStart || value > globalEnd) return false;
    const normalized = address.toLowerCase();
    if (
      normalized.startsWith("2001:db8:") ||
      normalized.startsWith("2001:10:") ||
      normalized.startsWith("2002:")
    )
      return false;
    return true;
  }
  return false;
}

function assertSafeHttpsUrl(value, base) {
  let url;
  try {
    url = base ? new URL(value, base) : new URL(value);
  } catch {
    throw new Error("Invalid redirect URL");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443")
  )
    throw new Error("Only public HTTPS redirects are allowed");
  const host = url.hostname
    .replace(/^\[|\]$/gu, "")
    .replace(/\.$/u, "")
    .toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    ["metadata", "metadata.google.internal", "metadata.azure.internal"].includes(host)
  )
    throw new Error("Private or metadata destination blocked");
  const ipVersion = isIP(host);
  if (ipVersion && !isPublicIpAddress(host))
    throw new Error("Private or special-use IP destination blocked");
  url.hostname = host;
  url.port = "";
  url.hash = "";
  return url;
}

function withTimeout(promise, timeoutMs) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(
        () => reject(new Error("Short-link expansion timed out.")),
        timeoutMs,
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

async function resolvePublicHost(hostname, resolver = dnsLookup) {
  const ipVersion = isIP(hostname);
  if (ipVersion) {
    if (!isPublicIpAddress(hostname)) throw new Error("Private IP destination blocked");
    return [{ address: hostname, family: ipVersion }];
  }
  const results = await resolver(hostname, { all: true, verbatim: true });
  if (
    !Array.isArray(results) ||
    results.length === 0 ||
    results.some((item) => !isPublicIpAddress(item.address))
  )
    throw new Error("DNS resolved to a private or non-public address");
  return results;
}

function requestOneRedirect(url, address, timeoutMs) {
  return new Promise((resolve, reject) => {
    const family = isIP(address);
    const req = httpsRequest(
      url,
      {
        method: "GET",
        headers: {
          "User-Agent": "CPA-Smartlink-LinkResolver/3.0",
          Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
          Range: "bytes=0-0",
        },
        servername: url.hostname,
        lookup: (_hostname, options, callback) => {
          const done = typeof options === "function" ? options : callback;
          done(null, address, family);
        },
      },
      (response) => {
        const result = {
          status: response.statusCode ?? 0,
          location: response.headers.location ?? null,
        };
        response.destroy();
        resolve(result);
      },
    );
    req.setTimeout(timeoutMs, () =>
      req.destroy(new Error("Short-link expansion timed out")),
    );
    req.on("error", reject);
    req.end();
  });
}

export async function expandKnownShortLink(value, options = {}) {
  let rawHost = "";
  try {
    const rawValue = typeof value === "string" ? value.trim() : "";
    rawHost = new URL(
      /^https?:\/\//iu.test(rawValue) ? rawValue : `https://${rawValue}`,
    ).hostname.toLowerCase();
  } catch {
    /* canonical validation below returns the safe error */
  }
  const canonicalOriginal = canonicalizeHttpsUrl(value);
  if (!canonicalOriginal)
    return {
      url: null,
      expanded: false,
      hops: 0,
      notice: "Enter a valid public HTTP or HTTPS link.",
    };
  const original = new URL(canonicalOriginal);
  const originalHost = original.hostname.toLowerCase();
  if (rawHost === "youtu.be") {
    return { url: canonicalOriginal, expanded: true, hops: 0, notice: null };
  }
  if (!KNOWN_SHORT_LINK_HOSTS.has(originalHost)) {
    return { url: canonicalOriginal, expanded: false, hops: 0, notice: null };
  }

  const resolver = options.resolveHost ?? dnsLookup;
  const requestHop = options.requestHop ?? requestOneRedirect;
  const maxHops = Number.isInteger(options.maxHops)
    ? Math.min(5, Math.max(1, options.maxHops))
    : 5;
  const timeoutMs = Number.isInteger(options.timeoutMs)
    ? Math.min(5000, Math.max(500, options.timeoutMs))
    : 3500;
  const deadline = Date.now() + timeoutMs;
  const remainingMs = () => Math.max(0, deadline - Date.now());
  const visited = new Set();
  let current;
  try {
    current = assertSafeHttpsUrl(canonicalOriginal);
  } catch {
    return {
      url: canonicalOriginal,
      expanded: false,
      hops: 0,
      notice:
        "The short link could not be safely expanded. The original HTTPS link will be used.",
    };
  }

  for (let redirects = 0; redirects <= maxHops; redirects += 1) {
    if (visited.has(current.href)) {
      return {
        url: canonicalOriginal,
        expanded: false,
        hops: redirects,
        notice: "A redirect loop was detected. The original HTTPS link will be used.",
      };
    }
    visited.add(current.href);
    try {
      const remaining = remainingMs();
      if (remaining <= 0) throw new Error("Short-link expansion timed out.");
      const addresses = await withTimeout(
        resolvePublicHost(current.hostname, resolver),
        remaining,
      );
      const requestBudget = remainingMs();
      if (requestBudget <= 0) throw new Error("Short-link expansion timed out.");
      const result = await withTimeout(
        Promise.resolve(requestHop(current, addresses[0].address, requestBudget)),
        requestBudget,
      );
      if (result.status >= 200 && result.status < 300) {
        const finalUrl = canonicalizeHttpsUrl(current.href) ?? canonicalOriginal;
        return {
          url: finalUrl,
          expanded: finalUrl !== canonicalOriginal,
          hops: redirects,
          notice: null,
        };
      }
      if (
        ![301, 302, 303, 307, 308].includes(result.status) ||
        typeof result.location !== "string" ||
        !result.location
      ) {
        return {
          url: canonicalOriginal,
          expanded: false,
          hops: redirects,
          notice:
            "The short link did not provide a safe public redirect. The original HTTPS link will be used.",
        };
      }
      if (redirects >= maxHops) {
        return {
          url: canonicalOriginal,
          expanded: false,
          hops: redirects,
          notice:
            "The short link exceeded the redirect limit. The original HTTPS link will be used.",
        };
      }
      const next = assertSafeHttpsUrl(result.location, current);
      if (visited.has(next.href)) {
        return {
          url: canonicalOriginal,
          expanded: false,
          hops: redirects + 1,
          notice: "A redirect loop was detected. The original HTTPS link will be used.",
        };
      }
      current = next;
    } catch {
      return {
        url: canonicalOriginal,
        expanded: false,
        hops: redirects,
        notice:
          "The short link could not be safely expanded. The original HTTPS link will be used.",
      };
    }
  }
  return {
    url: canonicalOriginal,
    expanded: false,
    hops: maxHops,
    notice:
      "The short link exceeded the redirect limit. The original HTTPS link will be used.",
  };
}
