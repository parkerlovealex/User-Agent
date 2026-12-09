import type { ClientHintBrand, ClientHints } from "./collection-types";

function parseBrands(value: string | null): ClientHintBrand[] {
  if (!value) return [];
  const matches = [...value.matchAll(/"([^"]+)";v="([^"]+)"/g)];
  return matches.slice(0, 8).map((match) => ({
    brand: (match[1] ?? "").slice(0, 64),
    version: (match[2] ?? "").slice(0, 32),
  }));
}

function parseQuoted(value: string | null): string | null {
  if (!value) return null;
  return value.replace(/^"|"$/g, "").slice(0, 64);
}

export function mergeClientHints(
  payloadHints: ClientHints | null,
  headers: Headers,
): ClientHints | null {
  const headerBrands = parseBrands(headers.get("sec-ch-ua"));
  const headerMobile = headers.get("sec-ch-ua-mobile");
  const headerPlatform = parseQuoted(headers.get("sec-ch-ua-platform"));
  const headerArchitecture = parseQuoted(headers.get("sec-ch-ua-arch"));
  const headerBitness = parseQuoted(headers.get("sec-ch-ua-bitness"));
  const headerModel = parseQuoted(headers.get("sec-ch-ua-model"));
  const headerPlatformVersion = parseQuoted(headers.get("sec-ch-ua-platform-version"));
  const merged: ClientHints = {
    brands: headerBrands.length ? headerBrands : (payloadHints?.brands ?? []),
    fullVersionList: payloadHints?.fullVersionList ?? [],
    mobile:
      headerMobile === "?1"
        ? true
        : headerMobile === "?0"
          ? false
          : (payloadHints?.mobile ?? null),
    platform: headerPlatform ?? payloadHints?.platform ?? null,
    architecture: payloadHints?.architecture ?? headerArchitecture,
    bitness: payloadHints?.bitness ?? headerBitness,
    model: payloadHints?.model ?? headerModel,
    platformVersion: payloadHints?.platformVersion ?? headerPlatformVersion,
    wow64: payloadHints?.wow64 ?? null,
  };

  const hasValues =
    merged.brands.length > 0 ||
    merged.fullVersionList.length > 0 ||
    merged.mobile !== null ||
    merged.platform !== null ||
    merged.model !== null;
  return hasValues ? merged : null;
}
