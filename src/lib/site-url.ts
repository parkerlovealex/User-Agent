const FALLBACK_SITE_URL = "https://your-project.vercel.app";
const DEFAULT_DISAGREE_REDIRECT = "https://www.google.com";

export function getSiteUrl(): URL {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (
    process.env.VERCEL_ENV === "production" &&
    (!configured || configured === FALLBACK_SITE_URL)
  ) {
    throw new Error("Configure the production NEXT_PUBLIC_SITE_URL before deployment.");
  }
  const configuredUrl = configured || FALLBACK_SITE_URL;
  const siteUrl = new URL(configuredUrl);

  if (process.env.NODE_ENV === "production" && siteUrl.protocol !== "https:") {
    throw new Error("NEXT_PUBLIC_SITE_URL must use HTTPS in production.");
  }

  if (
    siteUrl.username ||
    siteUrl.password ||
    siteUrl.pathname !== "/" ||
    siteUrl.search ||
    siteUrl.hash
  ) {
    throw new Error("NEXT_PUBLIC_SITE_URL must be an origin without a path.");
  }

  return new URL(`${siteUrl.origin}/`);
}

export function getDisagreeRedirectUrl(): string {
  const configuredUrl =
    process.env.NEXT_PUBLIC_DISAGREE_REDIRECT_URL?.trim() || DEFAULT_DISAGREE_REDIRECT;

  try {
    const destination = new URL(configuredUrl);
    if (destination.protocol !== "https:" && destination.protocol !== "http:") {
      return DEFAULT_DISAGREE_REDIRECT;
    }
    return destination.toString();
  } catch {
    return DEFAULT_DISAGREE_REDIRECT;
  }
}
