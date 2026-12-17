import { destinationUrl } from "./validation";

export type LinkPlatform = "android" | "ios" | "windows" | "macos" | "linux" | "all";
export type LinkCategory =
  | "browser"
  | "email"
  | "social"
  | "messaging"
  | "phone"
  | "maps"
  | "media"
  | "productivity"
  | "stores"
  | "other";

export type LinkField = {
  id: string;
  label: string;
  placeholder: string;
  type?: "text" | "url" | "email" | "tel" | "number";
  required?: boolean;
  maxLength?: number;
  step?: string;
};

export type LinkTemplate = {
  id: string;
  name: string;
  category: LinkCategory;
  platforms: LinkPlatform[];
  action: string;
  actions?: string[];
  description: string;
  fields: LinkField[];
  supportsFallback?: boolean;
  evidence: "documented";
  sourceUrl: string;
};

export type UniversalDestination = {
  destination: string;
  destinationType: "web" | "android_intent" | "custom_uri" | "system_uri";
  scheme: string;
  targetPlatform: LinkPlatform | null;
  templateId: string | null;
  requiresUserGesture: boolean;
  autoLaunchAfterNotice?: boolean;
  compatibilityNote: string;
  nestedWebUrl?: string;
  embeddedFallbackUrl?: string;
};

export type TemplateBuildResult =
  | {
      ok: true;
      destination: string;
      fallbackUrl?: string;
      templateId: string;
      targetPlatform: LinkPlatform | null;
    }
  | { ok: false; error: string };

export const LINK_CATEGORIES: Array<{ id: "all" | LinkCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "browser", label: "Browser" },
  { id: "email", label: "Email" },
  { id: "social", label: "Social" },
  { id: "messaging", label: "Messaging" },
  { id: "phone", label: "Phone" },
  { id: "maps", label: "Maps" },
  { id: "media", label: "Media" },
  { id: "productivity", label: "Productivity" },
  { id: "stores", label: "Stores" },
  { id: "other", label: "Other" },
];

export const LINK_PLATFORMS: Array<{ id: "auto" | LinkPlatform; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "android", label: "Android" },
  { id: "ios", label: "iOS" },
  { id: "windows", label: "Windows" },
  { id: "macos", label: "macOS" },
  { id: "linux", label: "Linux" },
];

export const ANDROID_BROWSER_PACKAGES: Array<{ id: string; name: string }> = [
  { id: "", name: "Default browser" },
  { id: "com.android.chrome", name: "Google Chrome" },
  { id: "org.mozilla.firefox", name: "Firefox" },
  { id: "com.brave.browser", name: "Brave" },
  { id: "com.microsoft.emmx", name: "Microsoft Edge" },
  { id: "com.sec.android.app.sbrowser", name: "Samsung Internet" },
  { id: "com.opera.browser", name: "Opera" },
];

export const LINK_TEMPLATES: LinkTemplate[] = [
  {
    id: "website",
    name: "Website",
    category: "browser",
    platforms: ["all"],
    action: "Open website",
    description: "Create a standard public HTTP or HTTPS link.",
    fields: [{ id: "url", label: "Website URL", placeholder: "https://example.com/page", type: "url", required: true, maxLength: 2048 }],
    evidence: "documented",
    sourceUrl: "https://www.iana.org/assignments/uri-schemes/uri-schemes.xhtml",
  },
  {
    id: "android-browser-intent",
    name: "Android browser",
    category: "browser",
    platforms: ["android"],
    action: "Open website in a browser",
    description: "Build a restricted Android VIEW intent for an HTTP or HTTPS website.",
    fields: [{ id: "url", label: "Website URL", placeholder: "https://example.com/page", type: "url", required: true, maxLength: 2048 }],
    supportsFallback: true,
    evidence: "documented",
    sourceUrl: "https://developer.chrome.com/docs/android/intents",
  },
  {
    id: "ios-chrome",
    name: "Chrome for iOS",
    category: "browser",
    platforms: ["ios"],
    action: "Open HTTPS page in Chrome",
    description: "Use Chrome's HTTPS URL scheme. App availability varies by device.",
    fields: [{ id: "url", label: "HTTPS website URL", placeholder: "https://example.com/page", type: "url", required: true, maxLength: 2048 }],
    evidence: "documented",
    sourceUrl: "https://chromium.googlesource.com/chromium/src/+/HEAD/docs/ios/opening_links_in_chrome.md",
  },
  {
    id: "email-compose",
    name: "Email",
    category: "email",
    platforms: ["all"],
    action: "Compose an email",
    description: "Open the default mail handler with a recipient and optional draft text.",
    fields: [
      { id: "recipient", label: "Recipient", placeholder: "person@example.com", type: "email", required: true, maxLength: 254 },
      { id: "subject", label: "Subject (optional)", placeholder: "Hello", maxLength: 160 },
      { id: "body", label: "Message (optional)", placeholder: "Write a draft message", maxLength: 500 },
    ],
    evidence: "documented",
    sourceUrl: "https://www.rfc-editor.org/rfc/rfc6068",
  },
  {
    id: "phone-dialer",
    name: "Phone dialer",
    category: "phone",
    platforms: ["all"],
    action: "Open dialer",
    description: "Open the device dialer. This does not place a call.",
    fields: [{ id: "phone", label: "Phone number", placeholder: "+8801700000000", type: "tel", required: true, maxLength: 24 }],
    evidence: "documented",
    sourceUrl: "https://www.rfc-editor.org/rfc/rfc3966",
  },
  {
    id: "sms-compose",
    name: "SMS",
    category: "messaging",
    platforms: ["all"],
    action: "Compose an SMS",
    description: "Open the messaging handler with a recipient. Nothing is sent automatically.",
    fields: [{ id: "phone", label: "Phone number", placeholder: "+8801700000000", type: "tel", required: true, maxLength: 24 }],
    evidence: "documented",
    sourceUrl: "https://www.rfc-editor.org/rfc/rfc5724",
  },
  {
    id: "whatsapp-chat",
    name: "WhatsApp",
    category: "messaging",
    platforms: ["all"],
    action: "Open a WhatsApp chat",
    actions: ["Open chat", "Prefill message"],
    description: "Use the public wa.me route; an optional message is only prefilled.",
    fields: [
      { id: "phone", label: "Phone number", placeholder: "8801700000000", type: "tel", required: true, maxLength: 24 },
      { id: "message", label: "Message (optional)", placeholder: "Hello", maxLength: 500 },
    ],
    evidence: "documented",
    sourceUrl: "https://faq.whatsapp.com/",
  },
  {
    id: "telegram-profile",
    name: "Telegram profile",
    category: "social",
    platforms: ["all"],
    action: "Open public profile",
    description: "Open a public Telegram username through its HTTPS link.",
    fields: [{ id: "username", label: "Username", placeholder: "telegram", required: true, maxLength: 32 }],
    evidence: "documented",
    sourceUrl: "https://core.telegram.org/api/links",
  },
  {
    id: "telegram-native",
    name: "Telegram app",
    category: "messaging",
    platforms: ["android", "ios"],
    action: "Open public profile in Telegram",
    description: "Use Telegram's resolve URI. The app must be installed and support the route.",
    fields: [{ id: "username", label: "Username", placeholder: "telegram", required: true, maxLength: 32 }],
    evidence: "documented",
    sourceUrl: "https://core.telegram.org/api/links",
  },
  {
    id: "google-maps-search",
    name: "Google Maps",
    category: "maps",
    platforms: ["all"],
    action: "Search for a place",
    description: "Open a public Google Maps search URL.",
    fields: [{ id: "query", label: "Place or address", placeholder: "Dhaka", required: true, maxLength: 180 }],
    evidence: "documented",
    sourceUrl: "https://developers.google.com/maps/documentation/urls/get-started",
  },
  {
    id: "android-geo",
    name: "Android map coordinates",
    category: "maps",
    platforms: ["android"],
    action: "Open coordinates in a map app",
    description: "Use the standard geo URI with validated latitude and longitude.",
    fields: [
      { id: "latitude", label: "Latitude", placeholder: "23.8103", type: "number", required: true, maxLength: 16 },
      { id: "longitude", label: "Longitude", placeholder: "90.4125", type: "number", required: true, maxLength: 16 },
      { id: "label", label: "Place label (optional)", placeholder: "Dhaka", maxLength: 100 },
    ],
    evidence: "documented",
    sourceUrl: "https://www.rfc-editor.org/rfc/rfc5870",
  },
  {
    id: "apple-maps-search",
    name: "Apple Maps",
    category: "maps",
    platforms: ["all"],
    action: "Search for a place",
    description: "Open a public Apple Maps search URL.",
    fields: [{ id: "query", label: "Place or address", placeholder: "Dhaka", required: true, maxLength: 180 }],
    evidence: "documented",
    sourceUrl: "https://developer.apple.com/library/archive/featuredarticles/iPhoneURLScheme_Reference/MapLinks/MapLinks.html",
  },
  {
    id: "spotify-track",
    name: "Spotify track",
    category: "media",
    platforms: ["all"],
    action: "Open a track",
    description: "Open a Spotify track URI. This does not bypass subscription or playback controls.",
    fields: [{ id: "trackId", label: "Spotify track ID", placeholder: "22-character track ID", required: true, maxLength: 22 }],
    evidence: "documented",
    sourceUrl: "https://developer.spotify.com/documentation/uri",
  },
  {
    id: "youtube-video",
    name: "YouTube video",
    category: "media",
    platforms: ["all"],
    action: "Open a public video",
    description: "Open a standard YouTube watch URL.",
    fields: [{ id: "videoId", label: "Video ID", placeholder: "11-character video ID", required: true, maxLength: 11 }],
    evidence: "documented",
    sourceUrl: "https://developers.google.com/youtube/v3/docs/videos",
  },
  {
    id: "play-store-listing",
    name: "Google Play listing",
    category: "stores",
    platforms: ["android"],
    action: "Open app listing",
    description: "Open a public Google Play details page; this does not install the app.",
    fields: [{ id: "packageId", label: "Android package ID", placeholder: "com.example.app", required: true, maxLength: 180 }],
    evidence: "documented",
    sourceUrl: "https://developer.android.com/distribute/marketing-tools/linking-to-google-play",
  },
  {
    id: "app-store-listing",
    name: "Apple App Store",
    category: "stores",
    platforms: ["ios", "macos"],
    action: "Open app listing",
    description: "Open a public App Store listing; this does not install the app.",
    fields: [{ id: "appId", label: "Numeric App Store ID", placeholder: "123456789", required: true, maxLength: 15 }],
    evidence: "documented",
    sourceUrl: "https://developer.apple.com/documentation/storekit",
  },
];

const templateById = new Map(LINK_TEMPLATES.map((template) => [template.id, template]));
const packagePattern = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/;
const usernamePattern = /^[A-Za-z0-9_]{5,32}$/;
const emailPattern = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;

function safeWebUrl(value: string, httpsOnly = false): URL | null {
  const normalized = destinationUrl(value);
  if (!normalized) return null;
  try {
    const url = new URL(normalized);
    if (httpsOnly && url.protocol !== "https:") return null;
    return url;
  } catch {
    return null;
  }
}

function cleanField(value: unknown, max = 500): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > max || /[\u0000-\u001f\u007f-\u009f]/u.test(text)) return null;
  return text;
}

function cleanPhone(value: unknown): string | null {
  const raw = cleanField(value, 24);
  if (!raw || !/^[+0-9 ().-]+$/.test(raw)) return null;
  const compact = raw.replace(/[ ().-]/g, "");
  if (!/^\+?[1-9][0-9]{6,14}$/.test(compact)) return null;
  return compact;
}

function validPercentEncoding(value: string): boolean {
  return !/%(?![0-9a-f]{2})/i.test(value) && !/%(?:00|0a|0d)/i.test(value);
}

function parseAndroidIntent(value: string): {
  nestedWebUrl: string;
  packageId: string | null;
  fallbackUrl?: string;
} | null {
  if (!value.startsWith("intent://")) return null;
  const marker = value.indexOf("#Intent;");
  if (marker < 0 || value.indexOf("#", marker + 1) >= 0) return null;
  const base = value.slice(0, marker);
  if (base.includes("#")) return null;
  const payload = value.slice(marker + "#Intent;".length);
  const endMarker = payload.endsWith(";end;") ? ";end;" : payload.endsWith(";end") ? ";end" : "";
  if (!endMarker) return null;
  const parameterText = payload.slice(0, -endMarker.length);
  if (!parameterText) return null;

  const fields = new Map<string, string>();
  for (const part of parameterText.split(";")) {
    const separator = part.indexOf("=");
    if (separator <= 0) return null;
    const key = part.slice(0, separator);
    const fieldValue = part.slice(separator + 1);
    if (fields.has(key) || !fieldValue || /[\s\u0000-\u001f\u007f]/u.test(fieldValue)) return null;
    fields.set(key, fieldValue);
  }

  const allowed = new Set(["scheme", "package", "action", "category", "S.browser_fallback_url"]);
  if ([...fields.keys()].some((key) => !allowed.has(key))) return null;
  const scheme = fields.get("scheme");
  if (scheme !== "http" && scheme !== "https") return null;
  const packageId = fields.get("package") ?? null;
  if (packageId && !ANDROID_BROWSER_PACKAGES.some((item) => item.id === packageId && item.id)) return null;
  const action = fields.get("action");
  if (action && action !== "android.intent.action.VIEW") return null;
  const category = fields.get("category");
  if (category && category !== "android.intent.category.BROWSABLE") return null;

  const nestedWebUrl = `${scheme}:${base.slice("intent:".length)}`;
  if (!safeWebUrl(nestedWebUrl)) return null;
  let fallbackUrl: string | undefined;
  const encodedFallback = fields.get("S.browser_fallback_url");
  if (encodedFallback !== undefined) {
    if (!validPercentEncoding(encodedFallback)) return null;
    try {
      fallbackUrl = decodeURIComponent(encodedFallback);
    } catch {
      return null;
    }
    if (!safeWebUrl(fallbackUrl, true)) return null;
  }
  return { nestedWebUrl, packageId, ...(fallbackUrl ? { fallbackUrl } : {}) };
}

function inferWebTemplate(url: URL): string {
  const host = url.hostname.toLowerCase();
  if (host === "wa.me" && /^\/[0-9]{8,15}\/?$/.test(url.pathname)) return "whatsapp-chat";
  if (host === "t.me" && /^\/[A-Za-z0-9_]{5,32}\/?$/.test(url.pathname)) return "telegram-profile";
  if ((host === "www.google.com" || host === "google.com") && url.pathname === "/maps/search/" && url.searchParams.get("api") === "1" && url.searchParams.has("query")) return "google-maps-search";
  if (host === "maps.apple.com" && url.searchParams.has("q")) return "apple-maps-search";
  if ((host === "www.youtube.com" || host === "youtube.com") && url.pathname === "/watch" && /^[A-Za-z0-9_-]{11}$/.test(url.searchParams.get("v") ?? "")) return "youtube-video";
  return "website";
}

export function inspectUniversalDestination(
  value: unknown,
  requestedTemplateId?: string | null,
): UniversalDestination | null {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 4096 ||
    new TextEncoder().encode(value).length > 4096
  )
    return null;
  if (value !== value.trim() || /[\u0000-\u001f\u007f-\u009f\s\\]/u.test(value) || !validPercentEncoding(value)) return null;

  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(value);
  if (!schemeMatch) return null;
  const scheme = schemeMatch[1].toLowerCase();
  let result: UniversalDestination | null = null;

  if (scheme === "http" || scheme === "https") {
    const normalized = destinationUrl(value);
    if (!normalized) return null;
    const url = new URL(normalized);
    const templateId = inferWebTemplate(url);
    result = {
      destination: normalized,
      destinationType: "web",
      scheme,
      targetPlatform: null,
      templateId,
      requiresUserGesture: false,
      compatibilityNote: "Standard web navigation. HTTPS app links may be handled by the operating system.",
    };
  } else if (scheme === "intent") {
    const parsed = parseAndroidIntent(value);
    if (!parsed) return null;
    result = {
      destination: value,
      destinationType: "android_intent",
      scheme,
      targetPlatform: "android",
      templateId: "android-browser-intent",
      requiresUserGesture: true,
      compatibilityNote: "Android browser intent. The target app may be missing or may not support this route.",
      nestedWebUrl: parsed.nestedWebUrl,
      ...(parsed.fallbackUrl ? { embeddedFallbackUrl: parsed.fallbackUrl } : {}),
    };
  } else if (scheme === "googlechromes") {
    const target = `https:${value.slice("googlechromes:".length)}`;
    if (!safeWebUrl(target, true)) return null;
    result = {
      destination: value,
      destinationType: "custom_uri",
      scheme,
      targetPlatform: "ios",
      templateId: "ios-chrome",
      requiresUserGesture: true,
      compatibilityNote: "Chrome for iOS URI. Chrome must be installed and support the route.",
      nestedWebUrl: target,
    };
  } else if (scheme === "mailto") {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if (url.hash || url.searchParams.size > 2) return null;
    let recipient = "";
    try { recipient = decodeURIComponent(url.pathname); } catch { return null; }
    if (!emailPattern.test(recipient) || recipient.includes(",")) return null;
    const allowedParams = new Set(["subject", "body"]);
    const seen = new Set<string>();
    for (const [key, fieldValue] of url.searchParams) {
      if (!allowedParams.has(key.toLowerCase()) || seen.has(key.toLowerCase()) || /[\r\n\u0000]/u.test(fieldValue)) return null;
      seen.add(key.toLowerCase());
      if (fieldValue.length > (key.toLowerCase() === "body" ? 500 : 160)) return null;
    }
    result = {
      destination: value,
      destinationType: "system_uri",
      scheme,
      targetPlatform: null,
      templateId: "email-compose",
      requiresUserGesture: true,
      compatibilityNote: "Opens a compatible mail composer. No message is sent automatically.",
    };
  } else if (scheme === "tel" || scheme === "sms" || scheme === "smsto") {
    const payload = value.slice(value.indexOf(":") + 1);
    if (payload.includes("?") || payload.includes("#") || !/^\+?[0-9().-]+$/.test(payload)) return null;
    const number = payload.replace(/[().-]/g, "");
    if (!/^\+?[1-9][0-9]{6,14}$/.test(number)) return null;
    result = {
      destination: value,
      destinationType: "system_uri",
      scheme,
      targetPlatform: null,
      templateId: scheme === "tel" ? "phone-dialer" : "sms-compose",
      requiresUserGesture: true,
      compatibilityNote: scheme === "tel" ? "Opens the dialer; it does not place a call." : "Opens a messaging handler; no message is sent automatically.",
    };
  } else if (scheme === "tg") {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if (
      url.hostname !== "resolve" ||
      url.pathname !== "" ||
      url.searchParams.size !== 1 ||
      url.hash ||
      url.username ||
      url.password ||
      url.port
    )
      return null;
    const username = url.searchParams.get("domain") ?? "";
    if (!usernamePattern.test(username) || !url.searchParams.has("domain")) return null;
    result = {
      destination: value,
      destinationType: "custom_uri",
      scheme,
      targetPlatform: null,
      templateId: "telegram-native",
      requiresUserGesture: true,
      compatibilityNote: "Telegram app URI. Telegram must be installed and support this route.",
    };
  } else if (scheme === "geo") {
    const match = /^geo:([+-]?(?:\d{1,2})(?:\.\d+)?),([+-]?(?:\d{1,3})(?:\.\d+)?)(?:\?q=([^#]*))?$/.exec(value);
    if (!match) return null;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
    if (match[3]) {
      if (match[3].includes("&")) return null;
      let label: string;
      try { label = decodeURIComponent(match[3]); } catch { return null; }
      if (!label || label.length > 100 || /[\r\n\u0000-\u001f]/u.test(label)) return null;
    }
    result = {
      destination: value,
      destinationType: "system_uri",
      scheme,
      targetPlatform: "android",
      templateId: "android-geo",
      requiresUserGesture: true,
      compatibilityNote: "Opens a compatible map handler. Map-app availability varies.",
    };
  } else if (scheme === "spotify") {
    const match = /^spotify:track:([A-Za-z0-9]{22})$/.exec(value);
    if (!match) return null;
    result = {
      destination: value,
      destinationType: "custom_uri",
      scheme,
      targetPlatform: null,
      templateId: "spotify-track",
      requiresUserGesture: true,
      compatibilityNote: "Spotify track URI. Spotify must be installed or have a compatible handler.",
    };
  } else if (scheme === "market") {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if (
      url.hostname !== "details" ||
      url.pathname !== "" ||
      url.searchParams.size !== 1 ||
      url.hash ||
      url.username ||
      url.password ||
      url.port
    )
      return null;
    const packageId = url.searchParams.get("id") ?? "";
    if (!packagePattern.test(packageId)) return null;
    result = {
      destination: value,
      destinationType: "system_uri",
      scheme,
      targetPlatform: "android",
      templateId: "play-store-listing",
      requiresUserGesture: true,
      compatibilityNote: "Opens a Google Play listing; it does not install the app.",
    };
  } else if (scheme === "itms-apps") {
    let url: URL;
    try { url = new URL(value); } catch { return null; }
    if (
      url.hostname !== "itunes.apple.com" ||
      !/^\/app\/(?:[a-z0-9-]+\/)?id[0-9]{5,15}\/?$/i.test(url.pathname) ||
      url.search ||
      url.hash ||
      url.username ||
      url.password ||
      url.port
    )
      return null;
    result = {
      destination: value,
      destinationType: "system_uri",
      scheme,
      targetPlatform: "ios",
      templateId: "app-store-listing",
      requiresUserGesture: true,
      compatibilityNote: "Opens an App Store listing; it does not install the app.",
    };
  }

  if (!result) return null;
  if (requestedTemplateId && requestedTemplateId !== result.templateId && !(requestedTemplateId === "website" && result.destinationType === "web")) return null;
  result.autoLaunchAfterNotice =
    result.destinationType !== "web" || result.templateId !== "website";
  return result;
}

export function buildTemplateLink(templateId: string, values: Record<string, string>): TemplateBuildResult {
  const template = templateById.get(templateId);
  if (!template) return { ok: false, error: "Choose a supported link template." };
  const get = (id: string, max = 500) => cleanField(values[id] ?? "", max);
  let destination = "";
  let fallbackUrl: string | undefined;

  switch (templateId) {
    case "website": {
      const url = get("url", 2048);
      const parsed = url ? safeWebUrl(url) : null;
      if (!parsed) return { ok: false, error: "Enter a valid public HTTP or HTTPS URL." };
      destination = parsed.href;
      break;
    }
    case "android-browser-intent": {
      const input = get("url", 2048);
      const url = input ? safeWebUrl(input) : null;
      if (!url || url.hash) return { ok: false, error: "Enter an HTTP or HTTPS URL without a fragment." };
      const browser = values.browser ?? "com.android.chrome";
      if (browser && !ANDROID_BROWSER_PACKAGES.some((item) => item.id === browser && item.id)) return { ok: false, error: "Choose an approved Android browser." };
      const fallback = get("fallbackUrl", 2048);
      if (fallback) {
        const parsedFallback = safeWebUrl(fallback, true);
        if (!parsedFallback) return { ok: false, error: "Fallback must be a valid public HTTPS URL." };
        fallbackUrl = parsedFallback.href;
      }
      const authorityAndPath = `${url.host}${url.pathname}${url.search}`;
      destination = `intent://${authorityAndPath}#Intent;scheme=${url.protocol.slice(0, -1)};${browser ? `package=${browser};` : ""}action=android.intent.action.VIEW;${fallbackUrl ? `S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};` : ""}end;`;
      break;
    }
    case "ios-chrome": {
      const input = get("url", 2048);
      const url = input ? safeWebUrl(input, true) : null;
      if (!url || url.hash) return { ok: false, error: "Enter an HTTPS URL without a fragment." };
      destination = `googlechromes://${url.host}${url.pathname}${url.search}`;
      break;
    }
    case "email-compose": {
      const recipient = get("recipient", 254);
      const subject = get("subject", 160) ?? "";
      const body = get("body", 500) ?? "";
      if (!recipient || !emailPattern.test(recipient)) return { ok: false, error: "Enter one valid email address." };
      if (/[\r\n]/u.test(subject + body)) return { ok: false, error: "Email fields cannot contain line breaks." };
      const query = new URLSearchParams();
      if (subject) query.set("subject", subject);
      if (body) query.set("body", body);
      destination = `mailto:${recipient}${query.size ? `?${query.toString()}` : ""}`;
      break;
    }
    case "phone-dialer":
    case "sms-compose": {
      const phone = cleanPhone(values.phone);
      if (!phone) return { ok: false, error: "Enter a valid international phone number." };
      destination = `${templateId === "phone-dialer" ? "tel" : "sms"}:${phone}`;
      break;
    }
    case "whatsapp-chat": {
      const phone = cleanPhone(values.phone)?.replace(/^\+/, "");
      if (!phone) return { ok: false, error: "Enter a valid WhatsApp phone number with country code." };
      const action = values.action ?? "Open chat";
      if (action !== "Open chat" && action !== "Prefill message")
        return { ok: false, error: "Choose a supported WhatsApp action." };
      const message = action === "Prefill message" ? get("message", 500) : null;
      if (action === "Prefill message" && !message)
        return { ok: false, error: "Enter a message to prefill." };
      destination = `https://wa.me/${phone}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
      break;
    }
    case "telegram-profile":
    case "telegram-native": {
      const username = get("username", 32)?.replace(/^@/, "");
      if (!username || !usernamePattern.test(username)) return { ok: false, error: "Enter a valid public Telegram username." };
      destination = templateId === "telegram-profile" ? `https://t.me/${username}` : `tg://resolve?domain=${username}`;
      break;
    }
    case "google-maps-search":
    case "apple-maps-search": {
      const query = get("query", 180);
      if (!query) return { ok: false, error: "Enter a place or address." };
      destination = templateId === "google-maps-search"
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
        : `https://maps.apple.com/?q=${encodeURIComponent(query)}`;
      break;
    }
    case "android-geo": {
      const latitudeText = get("latitude", 16);
      const longitudeText = get("longitude", 16);
      const latitude = latitudeText === null ? Number.NaN : Number(latitudeText);
      const longitude = longitudeText === null ? Number.NaN : Number(longitudeText);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return { ok: false, error: "Enter valid latitude and longitude values." };
      const label = get("label", 100);
      destination = `geo:${latitude},${longitude}${label ? `?q=${encodeURIComponent(label)}` : ""}`;
      break;
    }
    case "spotify-track": {
      const id = get("trackId", 22);
      if (!id || !/^[A-Za-z0-9]{22}$/.test(id)) return { ok: false, error: "Enter a 22-character Spotify track ID." };
      destination = `spotify:track:${id}`;
      break;
    }
    case "youtube-video": {
      const id = get("videoId", 11);
      if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return { ok: false, error: "Enter a valid 11-character YouTube video ID." };
      destination = `https://www.youtube.com/watch?v=${id}`;
      break;
    }
    case "play-store-listing": {
      const packageId = get("packageId", 180);
      if (!packageId || !packagePattern.test(packageId)) return { ok: false, error: "Enter a valid Android package ID." };
      destination = `market://details?id=${packageId}`;
      break;
    }
    case "app-store-listing": {
      const appId = get("appId", 15);
      if (!appId || !/^[0-9]{5,15}$/.test(appId)) return { ok: false, error: "Enter a valid numeric App Store ID." };
      destination = `itms-apps://itunes.apple.com/app/id${appId}`;
      break;
    }
    default:
      return { ok: false, error: "This link template is not enabled." };
  }

  const inspection = inspectUniversalDestination(destination, templateId);
  if (!inspection) return { ok: false, error: "The generated link did not pass validation." };
  return {
    ok: true,
    destination,
    ...(fallbackUrl ? { fallbackUrl } : {}),
    templateId,
    targetPlatform:
      template.platforms.length === 1
        ? template.platforms[0]
        : template.platforms.includes("all")
          ? "all"
          : null,
  };
}

export function templateByIdValue(templateId: string | null | undefined): LinkTemplate | undefined {
  return templateId ? templateById.get(templateId) : undefined;
}

export function appNameForDestination(
  destination: string,
  templateId?: string | null,
): string {
  const inspected = inspectUniversalDestination(destination, templateId);
  if (!inspected)
    return templateByIdValue(templateId)?.name ?? "Compatible app";

  if (inspected.scheme === "intent") {
    const parsed = parseAndroidIntent(destination);
    return (
      ANDROID_BROWSER_PACKAGES.find((item) => item.id === (parsed?.packageId ?? ""))?.name ??
      "Default browser"
    );
  }

  const knownNames: Record<string, string> = {
    mailto: "Default email app",
    tel: "Phone dialer",
    sms: "Default messaging app",
    smsto: "Default messaging app",
    geo: "Maps app",
    tg: "Telegram",
    spotify: "Spotify",
    market: "Google Play",
    "itms-apps": "Apple App Store",
    googlechromes: "Google Chrome",
  };
  const templateNames: Record<string, string> = {
    "whatsapp-chat": "WhatsApp",
    "telegram-profile": "Telegram",
    "google-maps-search": "Google Maps",
    "apple-maps-search": "Apple Maps",
    "youtube-video": "YouTube",
    "play-store-listing": "Google Play",
    "app-store-listing": "Apple App Store",
    "ios-chrome": "Google Chrome",
  };
  return templateNames[inspected.templateId ?? ""] ??
    knownNames[inspected.scheme] ??
    templateByIdValue(inspected.templateId ?? templateId)?.name ??
    "Compatible app";
}
