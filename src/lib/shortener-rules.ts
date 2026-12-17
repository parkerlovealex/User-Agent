import { randomInt } from "node:crypto";
import { isIP } from "node:net";
import { destinationUrl, type Destination } from "./validation";
import {
  isValidAutomaticSlug,
  isValidCustomAlias,
  isReservedRoute,
  PUBLIC_SLUG_ALPHABET,
  PUBLIC_AUTO_SLUG_CAPACITY,
  RESERVED_ROUTES,
} from "./shortener-shared";

export {
  isValidAutomaticSlug,
  isValidCustomAlias,
  isReservedRoute,
  PUBLIC_SLUG_ALPHABET,
  PUBLIC_AUTO_SLUG_CAPACITY,
  RESERVED_ROUTES,
};

export function generateAutomaticSlug(): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let slug = "";
    for (let index = 0; index < 4; index++)
      slug += PUBLIC_SLUG_ALPHABET[randomInt(PUBLIC_SLUG_ALPHABET.length)];
    if (isValidAutomaticSlug(slug)) return slug;
  }
  throw new Error("Could not generate a valid four-character short code.");
}

function privateIpv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  )
    return true;
  const [a, b, c] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 198 && (b === 18 || b === 19 || b === 51) && (b !== 51 || c === 100)) ||
    (a === 203 && b === 0 && c === 113) ||
    (a === 168 && b === 63 && c === 129) ||
    a >= 224
  );
}

function privateIpv6(address: string): boolean {
  const normalized = address.toLowerCase();
  return (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("::ffff:") ||
    normalized.startsWith("2001:db8:") ||
    normalized.startsWith("2001:0:") ||
    normalized.startsWith("2002:") ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    /^fe[89ab]/.test(normalized) ||
    normalized.startsWith("ff")
  );
}

export function publicDestinationUrl(value: unknown): Destination | null {
  const normalized = destinationUrl(value);
  if (!normalized) return null;
  try {
    const url = new URL(normalized);
    const hostname = url.hostname
      .replace(/^\[|\]$/g, "")
      .replace(/\.$/, "")
      .toLowerCase();
    const ipVersion = isIP(hostname);
    if (ipVersion === 4 && privateIpv4(hostname)) return null;
    if (ipVersion === 6 && privateIpv6(hostname)) return null;
    if (
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      hostname === "metadata" ||
      hostname === "metadata.google.internal" ||
      hostname === "metadata.azure.internal"
    )
      return null;
    return normalized;
  } catch {
    return null;
  }
}
