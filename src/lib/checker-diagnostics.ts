import { Resolver } from "node:dns/promises";
import { isIP } from "node:net";
import type { CheckerDiagnostics, ClientHints } from "./collection-types";
import { isPublicIp } from "./request-security";

async function resolvePtr(address: string): Promise<string[] | null> {
  const resolver = new Resolver({ timeout: 1000, tries: 1 });
  const timer = setTimeout(() => resolver.cancel(), 1200);
  try {
    const names = await resolver.reverse(address);
    return names.length ? names.slice(0, 5).map((name) => name.slice(0, 253)) : [];
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function headerValue(headers: Headers, name: string): string | null {
  return headers.get(name)?.slice(0, 512) || null;
}

export async function readCheckerDiagnostics(
  ip: string | null,
  headers: Headers,
  hints: ClientHints | null,
  allowDns: boolean,
): Promise<CheckerDiagnostics> {
  const version = ip ? isIP(ip) : 0;
  const publicIp = ip !== null && isPublicIp(ip);
  return {
    ipVersion: version === 4 ? "IPv4" : version === 6 ? "IPv6" : null,
    ipScope: publicIp ? "public" : ip ? "non-public" : "unknown",
    reverseDns: allowDns && ip && publicIp ? await resolvePtr(ip) : null,
    observedAt: new Date().toISOString(),
    ipTimezone:
      process.env.VERCEL === "1" ? headerValue(headers, "x-vercel-ip-timezone") : null,
    acceptLanguage: headerValue(headers, "accept-language"),
    acceptEncoding: headerValue(headers, "accept-encoding"),
    clientHints: hints,
  };
}
