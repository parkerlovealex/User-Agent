import { formatAddress, parseAddress } from "./subnet";

export const DNS_TYPES = [
  "A",
  "AAAA",
  "CNAME",
  "MX",
  "TXT",
  "NS",
  "SOA",
  "CAA",
  "PTR",
] as const;
export type DnsType = (typeof DNS_TYPES)[number];
export type ToolLookup =
  { kind: "ip"; target: string } | { kind: "dns"; target: string; recordType: DnsType };

export function normalizeIp(input: string): string | null {
  const address = parseAddress(input.trim());
  return address ? formatAddress(address.value, address.version) : null;
}

export function normalizeDomain(input: string): string | null {
  const value = input.trim().toLowerCase().replace(/\.$/, "");
  if (value.length > 253 || !value.includes(".") || parseAddress(value)) return null;
  const labels = value.split(".");
  if (!labels.every((label) => /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/.test(label)))
    return null;
  const tld = labels.at(-1) ?? "";
  if (!/^[a-z](?:[a-z0-9-]*[a-z0-9])?$/.test(tld)) return null;
  if (
    [
      "local",
      "localhost",
      "internal",
      "invalid",
      "test",
      "onion",
      "example",
      "arpa",
    ].includes(tld)
  )
    return null;
  return value;
}

export function reverseName(input: string): string | null {
  const address = parseAddress(input);
  if (!address) return null;
  if (address.version === 4)
    return `${input.split(".").reverse().join(".")}.in-addr.arpa`;
  return `${address.value.toString(16).padStart(32, "0").split("").reverse().join(".")}.ip6.arpa`;
}

export function isDnsType(value: unknown): value is DnsType {
  return DNS_TYPES.some((type) => type === value);
}

export function parseToolLookup(value: unknown): ToolLookup | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("kind" in value) ||
    !("target" in value) ||
    !("honeypot" in value)
  )
    return null;
  if (
    typeof value.target !== "string" ||
    value.target.length > 254 ||
    value.honeypot !== ""
  )
    return null;
  if (value.kind === "ip" && Object.keys(value).length === 3) {
    const target = normalizeIp(value.target);
    return target ? { kind: "ip", target } : null;
  }
  if (
    value.kind !== "dns" ||
    Object.keys(value).length !== 4 ||
    !("recordType" in value) ||
    !isDnsType(value.recordType)
  )
    return null;
  const target =
    value.recordType === "PTR"
      ? normalizeIp(value.target)
      : normalizeDomain(value.target);
  return target ? { kind: "dns", target, recordType: value.recordType } : null;
}
