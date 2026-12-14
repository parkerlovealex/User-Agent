export const PUBLIC_SLUG_ALPHABET = "34679CdfHjKmnPrUvWxY";
export const PUBLIC_AUTO_SLUG_CAPACITY = 67_200;

export const RESERVED_ROUTES = new Set([
  "about",
  "admin",
  "api",
  "apple-touch-icon",
  "assets",
  "favicon",
  "favicon.ico",
  "favicon.svg",
  "fonts",
  "health",
  "help",
  "icon",
  "images",
  "login",
  "manifest",
  "opengraph-image",
  "privacy",
  "report",
  "robots",
  "robots.txt",
  "s",
  "sitemap.xml",
  "sitemap",
  "static",
  "terms",
  "twitter-image",
  "well-known",
  "_next",
]);

export function isReservedRoute(value: string): boolean {
  return RESERVED_ROUTES.has(value.toLowerCase());
}

export function isValidCustomAlias(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 4 &&
    value.length <= 7 &&
    new RegExp(`^[${PUBLIC_SLUG_ALPHABET}]{4,7}$`).test(value) &&
    !isReservedRoute(value)
  );
}

export function isValidAutomaticSlug(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length === 4 &&
    new RegExp(`^[${PUBLIC_SLUG_ALPHABET}]{4}$`).test(value) &&
    /[A-Z]/.test(value) &&
    /[a-z]/.test(value) &&
    /[0-9]/.test(value) &&
    !isReservedRoute(value)
  );
}
