export const PUBLIC_SLUG_ALPHABET = "34679CdfHjKmnPrUvWxY";
export const VISITOR_COOKIE_NAME = "smartlink_visitor";
export const isValidVisitorCookie = (value: string | undefined): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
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
  "open-app",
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
    /^[A-Za-z0-9]{4,7}$/.test(value) &&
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
