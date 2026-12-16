export type VercelMetadata = {
  ja3Digest: string | null;
  ja4Digest: string | null;
  ipCountry: string | null;
  ipRegion: string | null;
  ipTimezone: string | null;
};

const emptyMetadata = (): VercelMetadata => ({
  ja3Digest: null,
  ja4Digest: null,
  ipCountry: null,
  ipRegion: null,
  ipTimezone: null,
});

function safeHeader(
  headers: Headers,
  name: string,
  pattern: RegExp,
  maximum: number,
): string | null {
  const value = headers.get(name)?.trim();
  if (!value || value.length > maximum || !pattern.test(value)) return null;
  return value;
}

// These platform headers are trusted only in Vercel's own runtime.
// No external lookup, inferred location, city, coordinates or postal data is used.
export function readVercelMetadata(
  headers: Headers,
  trustedPlatform = process.env.VERCEL === "1",
): VercelMetadata {
  if (!trustedPlatform) return emptyMetadata();

  return {
    ja3Digest: safeHeader(
      headers,
      "x-vercel-ja3-digest",
      /^[A-Za-z0-9._:+/=-]{1,128}$/,
      128,
    ),
    ja4Digest: safeHeader(
      headers,
      "x-vercel-ja4-digest",
      /^[A-Za-z0-9._:+/=-]{1,128}$/,
      128,
    ),
    ipCountry:
      safeHeader(headers, "x-vercel-ip-country", /^[A-Za-z]{2}$/, 2)?.toUpperCase() ??
      null,
    ipRegion: safeHeader(
      headers,
      "x-vercel-ip-country-region",
      /^[A-Za-z0-9_-]{1,64}$/,
      64,
    ),
    ipTimezone: safeHeader(
      headers,
      "x-vercel-ip-timezone",
      /^[A-Za-z0-9_+./-]{1,80}$/,
      80,
    ),
  };
}
