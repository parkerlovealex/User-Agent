import "server-only";
import { getDatabase } from "./database";
import { domainMatches } from "./security-domain-core";
export { domainMatches, normalizeDomain } from "./security-domain-core";

export type DomainKind = "blocked" | "allowed";
export type SafetyClassification = "safe" | "unknown" | "suspicious" | "blocked";

export async function classifyDestination(destination: string): Promise<{
  classification: SafetyClassification;
  provider: string;
  explanation: string;
  matchedDomain: string | null;
}> {
  let url: URL;
  try {
    url = new URL(destination);
  } catch {
    return {
      classification: "suspicious",
      provider: "local-policy",
      explanation: "Destination is not a valid absolute URL.",
      matchedDomain: null,
    };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return {
      classification: "suspicious",
      provider: "local-policy",
      explanation: "Only HTTP and HTTPS destinations are permitted.",
      matchedDomain: null,
    };
  }
  if (url.username || url.password) {
    return {
      classification: "suspicious",
      provider: "local-policy",
      explanation: "Destination contains embedded credentials.",
      matchedDomain: null,
    };
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const [blockedRows, allowedRows] = await Promise.all([
    getDatabase()`SELECT domain FROM smartlink_blocked_domains ORDER BY length(domain) DESC LIMIT 2_000`,
    getDatabase()`SELECT domain FROM smartlink_allowed_domains ORDER BY length(domain) DESC LIMIT 2_000`,
  ]);
  const blocked = (blockedRows as Array<{ domain: string }>).find((row) =>
    domainMatches(host, row.domain),
  );
  if (blocked) {
    return {
      classification: "blocked",
      provider: "local-domain-policy",
      explanation: `The destination matches the administrator blocklist entry ${blocked.domain}.`,
      matchedDomain: blocked.domain,
    };
  }
  const allowed = (allowedRows as Array<{ domain: string }>).find((row) =>
    domainMatches(host, row.domain),
  );
  if (allowed) {
    return {
      classification: "unknown",
      provider: "local-domain-policy",
      explanation: `The host matches the administrator allowlist entry ${allowed.domain}; allowlisting is not a safety guarantee and no external reputation provider was queried.`,
      matchedDomain: allowed.domain,
    };
  }
  return {
    classification: "unknown",
    provider: "local-policy",
    explanation:
      "No local blocklist match. No external threat-intelligence provider is configured, so safety remains unknown.",
    matchedDomain: null,
  };
}
