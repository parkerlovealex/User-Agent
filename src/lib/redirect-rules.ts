import { publicDestinationUrl } from "@/lib/shortener-rules";

export type RedirectContext = {
  deviceType: "mobile" | "tablet" | "desktop";
  os: "android" | "ios" | "windows" | "macos" | "linux" | "other";
  country: string;
  language: string;
};
export type RedirectRule = {
  id: string;
  position: number;
  deviceType: string | null;
  os: string | null;
  country: string | null;
  language: string | null;
  destinationUrl: string;
};
export function validateRedirectRules(value: unknown): RedirectRule[] | null {
  if (!Array.isArray(value) || value.length > 20) return null;
  const rules: RedirectRule[] = [];
  for (const [index, item] of value.entries()) {
    if (!item || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    const destination = publicDestinationUrl(row.destinationUrl);
    const optionalText = (candidate: unknown): string | null =>
      candidate === "" || candidate == null
        ? null
        : typeof candidate === "string"
          ? candidate
          : "__invalid__";
    const deviceType = optionalText(row.deviceType);
    const os = optionalText(row.os);
    const country = optionalText(row.country);
    const language = optionalText(row.language);
    if (
      !destination ||
      (deviceType !== null &&
        !["mobile", "tablet", "desktop"].includes(String(deviceType))) ||
      (os !== null &&
        !["android", "ios", "windows", "macos", "linux"].includes(String(os))) ||
      (country !== null && !/^[A-Z]{2}$/.test(String(country))) ||
      (language !== null && !/^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(String(language)))
    )
      return null;
    rules.push({
      id: String(row.id ?? `new-${index}`),
      position: index,
      deviceType,
      os,
      country,
      language,
      destinationUrl: destination,
    });
  }
  return rules;
}
export { matchRedirectRule } from "./redirect-rules-core.mjs";

export function redirectContextFromHeaders(source: Headers): RedirectContext {
  const ua = source.get("user-agent") ?? "";
  const os: RedirectContext["os"] = /Android/i.test(ua)
    ? "android"
    : /iPhone|iPad|iPod/i.test(ua)
      ? "ios"
      : /Windows/i.test(ua)
        ? "windows"
        : /Macintosh|Mac OS/i.test(ua)
          ? "macos"
          : /Linux/i.test(ua)
            ? "linux"
            : "other";
  const deviceType: RedirectContext["deviceType"] =
    /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))
      ? "tablet"
      : /Mobile|Android|iPhone/i.test(ua)
        ? "mobile"
        : "desktop";
  return {
    deviceType,
    os,
    country: (source.get("x-vercel-ip-country") ?? "").toUpperCase(),
    language: (source.get("accept-language") ?? "en").split(",")[0].split(";")[0],
  };
}
