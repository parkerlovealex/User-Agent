import { isIP } from "node:net";

export function normalizeDomain(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim().toLowerCase().replace(/\.$/, "");
  if (!value || value.length > 253 || /[\/:@?#\s]/.test(value)) return null;
  let hostname: string;
  try {
    const parsed = new URL(`https://${value}/`);
    if (
      parsed.username ||
      parsed.password ||
      parsed.port ||
      parsed.pathname !== "/" ||
      parsed.search ||
      parsed.hash
    )
      return null;
    hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return null;
  }
  if (isIP(hostname) || hostname === "localhost" || hostname.endsWith(".localhost"))
    return null;
  const labels = hostname.split(".");
  if (
    labels.length < 2 ||
    labels.some((label) => !/^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(label))
  )
    return null;
  return hostname;
}

export function domainMatches(hostname: string, domain: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  const candidate = domain.toLowerCase().replace(/\.$/, "");
  return host === candidate || host.endsWith(`.${candidate}`);
}
