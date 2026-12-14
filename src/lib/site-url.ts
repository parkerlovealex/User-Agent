const FALLBACK_SITE_URL = "https://your-project.vercel.app";

export function getSiteUrl(): URL {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (
    process.env.VERCEL_ENV === "production" &&
    (!configured || configured === FALLBACK_SITE_URL)
  ) {
    throw new Error("Configure the production NEXT_PUBLIC_SITE_URL before deployment.");
  }
  const configuredUrl = configured || "http://localhost:3000";
  const siteUrl = new URL(configuredUrl);

  if (process.env.VERCEL_ENV === "production" && siteUrl.protocol !== "https:") {
    throw new Error("NEXT_PUBLIC_SITE_URL must use HTTPS in production.");
  }

  if (
    !["http:", "https:"].includes(siteUrl.protocol) ||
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
