import { destinationUrl } from "./validation";
import {
  detectAppLink,
  canonicalizeHttpsUrl,
  getAppIdForTemplate,
  getAppDisplayName,
  getAppContentTypes,
  getContentTypeLabel,
  isTemplateCompatibleWithApp,
  normalizeDetectedTemplateId,
} from "./app-link-detection.mjs";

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

export type LinkStatus = "verified" | "fallback-only" | "not-verified";
export type BrandIconName =
  | "snapchat"
  | "instagram"
  | "facebook"
  | "messenger"
  | "tiktok"
  | "x"
  | "linkedin"
  | "discord"
  | "reddit"
  | "pinterest"
  | "signal"
  | "viber"
  | "netflix"
  | "twitch"
  | "soundcloud"
  | "waze"
  | "uber"
  | "zoom"
  | "teams"
  | "slack"
  | "notion"
  | "amazon"
  | "steam"
  | "whatsapp"
  | "telegram"
  | "spotify"
  | "youtube"
  | "google-play"
  | "app-store"
  | "chrome"
  | "google-maps"
  | "apple-maps";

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
  linkStatus: LinkStatus;
  brandIcon?: BrandIconName;
};

export type UniversalDestination = {
  destination: string;
  destinationType: "web" | "android_intent" | "custom_uri" | "system_uri";
  scheme: string;
  targetPlatform: LinkPlatform | null;
  templateId: string | null;
  requiresUserGesture: boolean;
  hasAppRoute?: boolean;
  compatibilityNote: string;
  nestedWebUrl?: string;
  embeddedFallbackUrl?: string;
};

export function resolveExternalFallback(
  destination: string,
  destinationType: UniversalDestination["destinationType"],
  explicitFallback: string | null | undefined,
  storedFallback: string | null | undefined,
  siteUrl: string,
): string {
  if (explicitFallback) return explicitFallback;
  if (destinationType === "web") return destination;
  if (storedFallback && storedFallback !== destination) return storedFallback;
  return siteUrl;
}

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
    linkStatus: "fallback-only",
    category: "browser",
    platforms: ["all"],
    action: "Open website",
    description: "Create a standard public HTTP or HTTPS link.",
    fields: [
      {
        id: "url",
        label: "Website URL",
        placeholder: "https://example.com/page",
        type: "url",
        required: true,
        maxLength: 2048,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://www.iana.org/assignments/uri-schemes/uri-schemes.xhtml",
  },
  {
    id: "android-browser-intent",
    name: "Android browser",
    linkStatus: "fallback-only",
    category: "browser",
    platforms: ["android"],
    action: "Open website in a browser",
    description: "Build a restricted Android VIEW intent for an HTTP or HTTPS website.",
    fields: [
      {
        id: "url",
        label: "Website URL",
        placeholder: "https://example.com/page",
        type: "url",
        required: true,
        maxLength: 2048,
      },
    ],
    supportsFallback: true,
    evidence: "documented",
    sourceUrl: "https://developer.chrome.com/docs/android/intents",
  },
  {
    id: "ios-chrome",
    name: "Chrome for iOS",
    brandIcon: "chrome",
    linkStatus: "not-verified",
    category: "browser",
    platforms: ["ios"],
    action: "Open HTTPS page in Chrome",
    description: "Use Chrome's HTTPS URL scheme. App availability varies by device.",
    fields: [
      {
        id: "url",
        label: "HTTPS website URL",
        placeholder: "https://example.com/page",
        type: "url",
        required: true,
        maxLength: 2048,
      },
    ],
    evidence: "documented",
    sourceUrl:
      "https://chromium.googlesource.com/chromium/src/+/HEAD/docs/ios/opening_links_in_chrome.md",
  },
  {
    id: "whatsapp-share-link",
    name: "WhatsApp share link",
    linkStatus: "fallback-only",
    brandIcon: "whatsapp",
    category: "messaging",
    platforms: ["all"],
    action: "Share a destination through WhatsApp",
    description:
      "Creates a WhatsApp click-to-chat share link with the HTTPS destination prefilled. A recipient chooses whether to send it. This identifies a WhatsApp share link; it does not detect or control WhatsApp's in-app browser.",
    fields: [
      {
        id: "url",
        label: "HTTPS destination URL",
        placeholder: "https://example.com/page",
        type: "url",
        required: true,
        maxLength: 2048,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://faq.whatsapp.com/5913398998672934/",
  },
  {
    id: "email-compose",
    name: "Email",
    linkStatus: "not-verified",
    category: "email",
    platforms: ["all"],
    action: "Compose an email",
    description:
      "Open the default mail handler with a recipient and optional draft text.",
    fields: [
      {
        id: "recipient",
        label: "Recipient",
        placeholder: "person@example.com",
        type: "email",
        required: true,
        maxLength: 254,
      },
      {
        id: "subject",
        label: "Subject (optional)",
        placeholder: "Hello",
        maxLength: 160,
      },
      {
        id: "body",
        label: "Message (optional)",
        placeholder: "Write a draft message",
        maxLength: 500,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://www.rfc-editor.org/rfc/rfc6068",
  },
  {
    id: "phone-dialer",
    name: "Phone dialer",
    linkStatus: "not-verified",
    category: "phone",
    platforms: ["all"],
    action: "Open dialer",
    description: "Open the device dialer. This does not place a call.",
    fields: [
      {
        id: "phone",
        label: "Phone number",
        placeholder: "+8801700000000",
        type: "tel",
        required: true,
        maxLength: 24,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://www.rfc-editor.org/rfc/rfc3966",
  },
  {
    id: "sms-compose",
    name: "SMS",
    linkStatus: "not-verified",
    category: "messaging",
    platforms: ["all"],
    action: "Compose an SMS",
    description:
      "Open the messaging handler with a recipient. Nothing is sent automatically.",
    fields: [
      {
        id: "phone",
        label: "Phone number",
        placeholder: "+8801700000000",
        type: "tel",
        required: true,
        maxLength: 24,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://www.rfc-editor.org/rfc/rfc5724",
  },
  {
    id: "whatsapp-chat",
    name: "WhatsApp",
    linkStatus: "fallback-only",
    brandIcon: "whatsapp",
    category: "messaging",
    platforms: ["all"],
    action: "Open a WhatsApp chat",
    actions: ["Open chat", "Prefill message"],
    description: "Use the public wa.me route; an optional message is only prefilled.",
    fields: [
      {
        id: "phone",
        label: "Phone number",
        placeholder: "8801700000000",
        type: "tel",
        required: true,
        maxLength: 24,
      },
      {
        id: "message",
        label: "Message (optional)",
        placeholder: "Hello",
        maxLength: 500,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://faq.whatsapp.com/",
  },
  {
    id: "telegram-profile",
    name: "Telegram profile",
    linkStatus: "fallback-only",
    brandIcon: "telegram",
    category: "social",
    platforms: ["all"],
    action: "Open public profile",
    description: "Open a public Telegram username through its HTTPS link.",
    fields: [
      {
        id: "username",
        label: "Username",
        placeholder: "telegram",
        required: true,
        maxLength: 32,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://core.telegram.org/api/links",
  },
  {
    id: "telegram-native",
    name: "Telegram app",
    linkStatus: "not-verified",
    brandIcon: "telegram",
    category: "messaging",
    platforms: ["android", "ios"],
    action: "Open public profile in Telegram",
    description:
      "Use Telegram's resolve URI. The app must be installed and support the route.",
    fields: [
      {
        id: "username",
        label: "Username",
        placeholder: "telegram",
        required: true,
        maxLength: 32,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://core.telegram.org/api/links",
  },
  {
    id: "google-maps-search",
    name: "Google Maps",
    brandIcon: "google-maps",
    linkStatus: "fallback-only",
    category: "maps",
    platforms: ["all"],
    action: "Search for a place",
    description: "Open a public Google Maps search URL.",
    fields: [
      {
        id: "query",
        label: "Place or address",
        placeholder: "Dhaka",
        required: true,
        maxLength: 180,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://developers.google.com/maps/documentation/urls/get-started",
  },
  {
    id: "android-geo",
    name: "Android map coordinates",
    linkStatus: "not-verified",
    category: "maps",
    platforms: ["android"],
    action: "Open coordinates in a map app",
    description: "Use the standard geo URI with validated latitude and longitude.",
    fields: [
      {
        id: "latitude",
        label: "Latitude",
        placeholder: "23.8103",
        type: "number",
        required: true,
        maxLength: 16,
      },
      {
        id: "longitude",
        label: "Longitude",
        placeholder: "90.4125",
        type: "number",
        required: true,
        maxLength: 16,
      },
      {
        id: "label",
        label: "Place label (optional)",
        placeholder: "Dhaka",
        maxLength: 100,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://www.rfc-editor.org/rfc/rfc5870",
  },
  {
    id: "apple-maps-search",
    name: "Apple Maps",
    brandIcon: "apple-maps",
    linkStatus: "fallback-only",
    category: "maps",
    platforms: ["all"],
    action: "Search for a place",
    description: "Open a public Apple Maps search URL.",
    fields: [
      {
        id: "query",
        label: "Place or address",
        placeholder: "Dhaka",
        required: true,
        maxLength: 180,
      },
    ],
    evidence: "documented",
    sourceUrl:
      "https://developer.apple.com/library/archive/featuredarticles/iPhoneURLScheme_Reference/MapLinks/MapLinks.html",
  },
  {
    id: "spotify-track",
    name: "Spotify track",
    linkStatus: "not-verified",
    brandIcon: "spotify",
    category: "media",
    platforms: ["all"],
    action: "Open a track",
    description:
      "Open a Spotify track URI. This does not bypass subscription or playback controls.",
    fields: [
      {
        id: "trackId",
        label: "Spotify track ID",
        placeholder: "22-character track ID",
        required: true,
        maxLength: 22,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://developer.spotify.com/documentation/uri",
  },
  {
    id: "youtube-video",
    name: "YouTube video",
    linkStatus: "fallback-only",
    brandIcon: "youtube",
    category: "media",
    platforms: ["all"],
    action: "Open a public video",
    description: "Open a standard YouTube watch URL.",
    fields: [
      {
        id: "videoId",
        label: "Video ID",
        placeholder: "11-character video ID",
        required: true,
        maxLength: 11,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://developers.google.com/youtube/v3/docs/videos",
  },
  {
    id: "play-store-listing",
    name: "Google Play listing",
    linkStatus: "not-verified",
    brandIcon: "google-play",
    category: "stores",
    platforms: ["android"],
    action: "Open app listing",
    description:
      "Open a public Google Play details page; this does not install the app.",
    fields: [
      {
        id: "packageId",
        label: "App listing identifier",
        placeholder: "Example: app identifier",
        required: true,
        maxLength: 180,
      },
    ],
    evidence: "documented",
    sourceUrl:
      "https://developer.android.com/distribute/marketing-tools/linking-to-google-play",
  },
  {
    id: "app-store-listing",
    name: "Apple App Store",
    linkStatus: "not-verified",
    brandIcon: "app-store",
    category: "stores",
    platforms: ["ios", "macos"],
    action: "Open app listing",
    description: "Open a public App Store listing; this does not install the app.",
    fields: [
      {
        id: "appId",
        label: "Numeric App Store ID",
        placeholder: "123456789",
        required: true,
        maxLength: 15,
      },
    ],
    evidence: "documented",
    sourceUrl: "https://developer.apple.com/documentation/storekit",
  },
  {
    id: "snapchat-profile",
    name: "Snapchat profile",
    category: "social",
    platforms: ["all"],
    action: "Open a Snapchat profile",
    description:
      "Open a public Snapchat add/profile route. The HTTPS page is the safe browser fallback; app handoff is not device-tested.",
    fields: [
      {
        id: "username",
        label: "Username",
        placeholder: "snapchat",
        required: true,
        maxLength: 32,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "snapchat",
    evidence: "documented",
    sourceUrl: "https://help.snapchat.com/hc/en-us",
  },
  {
    id: "instagram-profile",
    name: "Instagram profile",
    category: "social",
    platforms: ["all"],
    action: "Open an Instagram profile",
    description: "Open a public Instagram profile using its HTTPS profile route.",
    fields: [
      {
        id: "username",
        label: "Username",
        placeholder: "instagram",
        required: true,
        maxLength: 30,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "instagram",
    evidence: "documented",
    sourceUrl: "https://developers.facebook.com/docs/instagram-platform/",
  },
  {
    id: "instagram-post",
    name: "Instagram post",
    category: "social",
    platforms: ["all"],
    action: "Open an Instagram post",
    description: "Open a public Instagram post by shortcode using its HTTPS route.",
    fields: [
      {
        id: "shortcode",
        label: "Post shortcode",
        placeholder: "C0abc123XYZ",
        required: true,
        maxLength: 20,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "instagram",
    evidence: "documented",
    sourceUrl: "https://developers.facebook.com/docs/instagram-platform/",
  },
  {
    id: "instagram-reel",
    name: "Instagram reel",
    category: "social",
    platforms: ["all"],
    action: "Open an Instagram reel",
    description: "Open a public Instagram reel by shortcode using its HTTPS route.",
    fields: [
      {
        id: "shortcode",
        label: "Reel shortcode",
        placeholder: "C0abc123XYZ",
        required: true,
        maxLength: 20,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "instagram",
    evidence: "documented",
    sourceUrl: "https://developers.facebook.com/docs/instagram-platform/",
  },
  {
    id: "facebook-profile",
    name: "Facebook profile or page",
    category: "social",
    platforms: ["all"],
    action: "Open a Facebook profile or page",
    description: "Open a public Facebook profile/page username or vanity path.",
    fields: [
      {
        id: "username",
        label: "Username or page name",
        placeholder: "facebook",
        required: true,
        maxLength: 100,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "facebook",
    evidence: "documented",
    sourceUrl: "https://developers.facebook.com/docs/graph-api/",
  },
  {
    id: "messenger-chat",
    name: "Messenger chat",
    category: "messaging",
    platforms: ["all"],
    action: "Open a Messenger conversation",
    description:
      "Open a public Messenger m.me conversation link. The browser route remains available if app handoff is unavailable.",
    fields: [
      {
        id: "username",
        label: "Username or page name",
        placeholder: "example.page",
        required: true,
        maxLength: 100,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "messenger",
    evidence: "documented",
    sourceUrl: "https://developers.facebook.com/docs/messenger-platform/",
  },
  {
    id: "tiktok-profile",
    name: "TikTok profile",
    category: "social",
    platforms: ["all"],
    action: "Open a TikTok profile",
    description: "Open a public TikTok profile by username.",
    fields: [
      {
        id: "username",
        label: "Username",
        placeholder: "tiktok",
        required: true,
        maxLength: 24,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "tiktok",
    evidence: "documented",
    sourceUrl: "https://developers.tiktok.com/doc/",
  },
  {
    id: "tiktok-video",
    name: "TikTok video",
    category: "media",
    platforms: ["all"],
    action: "Open a TikTok video",
    description: "Open a TikTok video using its public username and video ID route.",
    fields: [
      {
        id: "username",
        label: "Creator username",
        placeholder: "tiktok",
        required: true,
        maxLength: 24,
      },
      {
        id: "videoId",
        label: "Video ID",
        placeholder: "1234567890123456789",
        required: true,
        maxLength: 25,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "tiktok",
    evidence: "documented",
    sourceUrl: "https://developers.tiktok.com/doc/",
  },
  {
    id: "x-profile",
    name: "X profile",
    category: "social",
    platforms: ["all"],
    action: "Open an X profile",
    description: "Open a public X profile by username.",
    fields: [
      {
        id: "username",
        label: "Username",
        placeholder: "OpenAI",
        required: true,
        maxLength: 15,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "x",
    evidence: "documented",
    sourceUrl: "https://developer.x.com/en/docs",
  },
  {
    id: "x-post",
    name: "X post",
    category: "social",
    platforms: ["all"],
    action: "Open an X post",
    description: "Open a public X post by its numeric status ID.",
    fields: [
      {
        id: "postId",
        label: "Post ID",
        placeholder: "1234567890123456789",
        required: true,
        maxLength: 25,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "x",
    evidence: "documented",
    sourceUrl: "https://developer.x.com/en/docs",
  },
  {
    id: "linkedin-profile",
    name: "LinkedIn profile",
    category: "social",
    platforms: ["all"],
    action: "Open a LinkedIn profile",
    description: "Open a public LinkedIn member profile by its vanity slug.",
    fields: [
      {
        id: "slug",
        label: "Profile slug",
        placeholder: "jane-doe",
        required: true,
        maxLength: 100,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "linkedin",
    evidence: "documented",
    sourceUrl: "https://learn.microsoft.com/en-us/linkedin/",
  },
  {
    id: "linkedin-company",
    name: "LinkedIn company",
    category: "social",
    platforms: ["all"],
    action: "Open a LinkedIn company page",
    description: "Open a public LinkedIn company page by its vanity slug.",
    fields: [
      {
        id: "slug",
        label: "Company slug",
        placeholder: "microsoft",
        required: true,
        maxLength: 100,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "linkedin",
    evidence: "documented",
    sourceUrl: "https://learn.microsoft.com/en-us/linkedin/",
  },
  {
    id: "discord-user",
    name: "Discord user",
    category: "social",
    platforms: ["all"],
    action: "Open a Discord user profile",
    description: "Open a Discord user profile using its numeric user ID.",
    fields: [
      {
        id: "userId",
        label: "Discord user ID",
        placeholder: "123456789012345678",
        required: true,
        maxLength: 20,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "discord",
    evidence: "documented",
    sourceUrl: "https://discord.com/developers/docs/intro",
  },
  {
    id: "discord-invite",
    name: "Discord invite",
    category: "messaging",
    platforms: ["all"],
    action: "Open a Discord server invite",
    description:
      "Open a Discord server invite code. Invite availability is controlled by the server.",
    fields: [
      {
        id: "inviteCode",
        label: "Invite code",
        placeholder: "abcDEF123",
        required: true,
        maxLength: 32,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "discord",
    evidence: "documented",
    sourceUrl: "https://discord.com/developers/docs/resources/invite",
  },
  {
    id: "reddit-profile",
    name: "Reddit profile",
    category: "social",
    platforms: ["all"],
    action: "Open a Reddit profile",
    description: "Open a public Reddit user profile.",
    fields: [
      {
        id: "username",
        label: "Username",
        placeholder: "spez",
        required: true,
        maxLength: 21,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "reddit",
    evidence: "documented",
    sourceUrl: "https://www.reddit.com/dev/api/",
  },
  {
    id: "reddit-community",
    name: "Reddit community",
    category: "social",
    platforms: ["all"],
    action: "Open a Reddit community",
    description: "Open a public subreddit.",
    fields: [
      {
        id: "subreddit",
        label: "Community name",
        placeholder: "technology",
        required: true,
        maxLength: 21,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "reddit",
    evidence: "documented",
    sourceUrl: "https://www.reddit.com/dev/api/",
  },
  {
    id: "reddit-post",
    name: "Reddit post",
    category: "social",
    platforms: ["all"],
    action: "Open a Reddit post",
    description: "Open a Reddit post using its public post ID.",
    fields: [
      {
        id: "postId",
        label: "Post ID",
        placeholder: "abc123",
        required: true,
        maxLength: 12,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "reddit",
    evidence: "documented",
    sourceUrl: "https://www.reddit.com/dev/api/",
  },
  {
    id: "pinterest-profile",
    name: "Pinterest profile",
    category: "social",
    platforms: ["all"],
    action: "Open a Pinterest profile",
    description: "Open a public Pinterest profile by username.",
    fields: [
      {
        id: "username",
        label: "Username",
        placeholder: "pinterest",
        required: true,
        maxLength: 30,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "pinterest",
    evidence: "documented",
    sourceUrl: "https://developers.pinterest.com/",
  },
  {
    id: "pinterest-pin",
    name: "Pinterest pin",
    category: "media",
    platforms: ["all"],
    action: "Open a Pinterest pin",
    description: "Open a public Pinterest pin by its numeric ID.",
    fields: [
      {
        id: "pinId",
        label: "Pin ID",
        placeholder: "123456789012345678",
        required: true,
        maxLength: 20,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "pinterest",
    evidence: "documented",
    sourceUrl: "https://developers.pinterest.com/",
  },
  {
    id: "signal-chat",
    name: "Signal chat link",
    category: "messaging",
    platforms: ["all"],
    action: "Open a Signal share link",
    description:
      "Create a Signal phone-number share link. Signal/app handoff is not device-tested; signal.me provides the safe HTTPS fallback.",
    fields: [
      {
        id: "phone",
        label: "Phone number",
        placeholder: "+8801700000000",
        type: "tel",
        required: true,
        maxLength: 24,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "signal",
    evidence: "documented",
    sourceUrl: "https://support.signal.org/",
  },
  {
    id: "viber-chat",
    name: "Viber chat",
    category: "messaging",
    platforms: ["all"],
    action: "Open a Viber chat",
    description:
      "Build a Viber chat URI by phone number. Native handoff is not verified; fallback opens the official Viber website.",
    fields: [
      {
        id: "phone",
        label: "Phone number",
        placeholder: "+8801700000000",
        type: "tel",
        required: true,
        maxLength: 24,
      },
    ],
    linkStatus: "not-verified",
    brandIcon: "viber",
    evidence: "documented",
    sourceUrl: "https://developers.viber.com/docs/",
  },
  {
    id: "netflix-title",
    name: "Netflix title",
    category: "media",
    platforms: ["all"],
    action: "Open a Netflix title",
    description: "Open a public Netflix title page by its numeric title ID.",
    fields: [
      {
        id: "titleId",
        label: "Netflix title ID",
        placeholder: "80057281",
        required: true,
        maxLength: 12,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "netflix",
    evidence: "documented",
    sourceUrl: "https://help.netflix.com/",
  },
  {
    id: "twitch-channel",
    name: "Twitch channel",
    category: "media",
    platforms: ["all"],
    action: "Open a Twitch channel",
    description: "Open a public Twitch channel by name.",
    fields: [
      {
        id: "channel",
        label: "Channel name",
        placeholder: "twitch",
        required: true,
        maxLength: 25,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "twitch",
    evidence: "documented",
    sourceUrl: "https://dev.twitch.tv/docs/",
  },
  {
    id: "soundcloud-profile",
    name: "SoundCloud profile",
    category: "media",
    platforms: ["all"],
    action: "Open a SoundCloud profile",
    description: "Open a public SoundCloud creator profile.",
    fields: [
      {
        id: "username",
        label: "Creator name",
        placeholder: "soundcloud",
        required: true,
        maxLength: 40,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "soundcloud",
    evidence: "documented",
    sourceUrl: "https://developers.soundcloud.com/docs/api/guide",
  },
  {
    id: "soundcloud-track",
    name: "SoundCloud track",
    category: "media",
    platforms: ["all"],
    action: "Open a SoundCloud track",
    description: "Open a public SoundCloud track using its creator and track slugs.",
    fields: [
      {
        id: "username",
        label: "Creator name",
        placeholder: "artist",
        required: true,
        maxLength: 40,
      },
      {
        id: "track",
        label: "Track slug",
        placeholder: "track-name",
        required: true,
        maxLength: 80,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "soundcloud",
    evidence: "documented",
    sourceUrl: "https://developers.soundcloud.com/docs/api/guide",
  },
  {
    id: "waze-navigation",
    name: "Waze navigation",
    category: "maps",
    platforms: ["android", "ios"],
    action: "Navigate with Waze",
    description:
      "Create a Waze navigation URL from validated coordinates. HTTPS route is the browser fallback.",
    fields: [
      {
        id: "latitude",
        label: "Latitude",
        placeholder: "23.8103",
        type: "number",
        required: true,
        maxLength: 16,
      },
      {
        id: "longitude",
        label: "Longitude",
        placeholder: "90.4125",
        type: "number",
        required: true,
        maxLength: 16,
      },
      {
        id: "label",
        label: "Place label (optional)",
        placeholder: "Dhaka",
        maxLength: 100,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "waze",
    evidence: "documented",
    sourceUrl: "https://developers.google.com/waze/deeplinks",
  },
  {
    id: "uber-destination",
    name: "Uber destination",
    category: "maps",
    platforms: ["android", "ios"],
    action: "Set an Uber destination",
    description:
      "Create an Uber ride deep link with a destination coordinate. The HTTPS ride page is the safe fallback.",
    fields: [
      {
        id: "latitude",
        label: "Latitude",
        placeholder: "23.8103",
        type: "number",
        required: true,
        maxLength: 16,
      },
      {
        id: "longitude",
        label: "Longitude",
        placeholder: "90.4125",
        type: "number",
        required: true,
        maxLength: 16,
      },
      {
        id: "label",
        label: "Destination label (optional)",
        placeholder: "Airport",
        maxLength: 100,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "uber",
    evidence: "documented",
    sourceUrl:
      "https://developer.uber.com/docs/riders/ride-requests/tutorials/deep-links/introduction",
  },
  {
    id: "zoom-meeting",
    name: "Zoom meeting",
    category: "productivity",
    platforms: ["all"],
    action: "Join a Zoom meeting",
    description:
      "Open a Zoom meeting by meeting ID. The HTTPS meeting route remains available in a browser.",
    fields: [
      {
        id: "meetingId",
        label: "Meeting ID",
        placeholder: "123456789",
        required: true,
        maxLength: 12,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "zoom",
    evidence: "documented",
    sourceUrl: "https://developers.zoom.us/docs/integrations/deep-links/",
  },
  {
    id: "teams-chat",
    name: "Microsoft Teams chat",
    category: "productivity",
    platforms: ["all"],
    action: "Open a Teams chat",
    description: "Open a Teams one-to-one chat using the recipient email address.",
    fields: [
      {
        id: "email",
        label: "Recipient email",
        placeholder: "person@example.com",
        type: "email",
        required: true,
        maxLength: 254,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "teams",
    evidence: "documented",
    sourceUrl:
      "https://learn.microsoft.com/en-us/microsoftteams/platform/concepts/build-and-test/deep-links",
  },
  {
    id: "slack-channel",
    name: "Slack channel",
    category: "productivity",
    platforms: ["all"],
    action: "Open a Slack channel",
    description:
      "Open a channel in a Slack workspace using the workspace subdomain and channel ID.",
    fields: [
      {
        id: "workspace",
        label: "Workspace subdomain",
        placeholder: "acme",
        required: true,
        maxLength: 50,
      },
      {
        id: "channelId",
        label: "Channel ID",
        placeholder: "C0123456789",
        required: true,
        maxLength: 32,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "slack",
    evidence: "documented",
    sourceUrl: "https://api.slack.com/reference/deep-linking",
  },
  {
    id: "notion-page",
    name: "Notion page",
    category: "productivity",
    platforms: ["all"],
    action: "Open a Notion page",
    description:
      "Open a public Notion page URL. Private pages still require access in Notion.",
    fields: [
      {
        id: "pageUrl",
        label: "Public Notion page URL",
        placeholder: "https://www.notion.so/workspace/page-id",
        type: "url",
        required: true,
        maxLength: 2048,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "notion",
    evidence: "documented",
    sourceUrl: "https://developers.notion.com/",
  },
  {
    id: "amazon-product",
    name: "Amazon product",
    category: "stores",
    platforms: ["all"],
    action: "Open an Amazon product",
    description: "Open an Amazon product detail page by its 10-character ASIN.",
    fields: [
      {
        id: "asin",
        label: "ASIN",
        placeholder: "B0XXXXXXXX",
        required: true,
        maxLength: 10,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "amazon",
    evidence: "documented",
    sourceUrl: "https://www.amazon.com/",
  },
  {
    id: "steam-app",
    name: "Steam app",
    category: "stores",
    platforms: ["all"],
    action: "Open a Steam store app",
    description: "Open a Steam store listing by its numeric app ID.",
    fields: [
      {
        id: "appId",
        label: "Steam app ID",
        placeholder: "730",
        required: true,
        maxLength: 12,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "steam",
    evidence: "documented",
    sourceUrl: "https://partner.steamgames.com/doc/webapi_overview",
  },
  {
    id: "steam-profile",
    name: "Steam profile",
    category: "social",
    platforms: ["all"],
    action: "Open a Steam profile",
    description: "Open a Steam community profile using its vanity name.",
    fields: [
      {
        id: "vanity",
        label: "Profile vanity name",
        placeholder: "gaben",
        required: true,
        maxLength: 32,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "steam",
    evidence: "documented",
    sourceUrl: "https://partner.steamgames.com/doc/webapi_overview",
  },
  {
    id: "facebook-post",
    name: "Facebook post",
    category: "social",
    platforms: ["all"],
    action: "Open a Facebook post",
    description: "Open a public Facebook post using its page/profile name and post ID.",
    fields: [
      {
        id: "username",
        label: "Page or profile name",
        placeholder: "example.page",
        required: true,
        maxLength: 100,
      },
      {
        id: "postId",
        label: "Post ID",
        placeholder: "123456789012345",
        required: true,
        maxLength: 40,
      },
    ],
    linkStatus: "fallback-only",
    brandIcon: "facebook",
    evidence: "documented",
    sourceUrl: "https://developers.facebook.com/docs/graph-api/",
  },
];

const templateById = new Map(LINK_TEMPLATES.map((template) => [template.id, template]));
// Legacy database rows retain their old key; all current UI and new links use the honest label/key.
templateById.set("whatsapp-in-app-browser", templateById.get("whatsapp-share-link")!);
const packagePattern = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/;
const usernamePattern = /^[A-Za-z0-9_]{5,32}$/;
const emailPattern =
  /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;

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
  if (!text || text.length > max || /[\u0000-\u001f\u007f-\u009f]/u.test(text))
    return null;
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
  const endMarker = payload.endsWith(";end;")
    ? ";end;"
    : payload.endsWith(";end")
      ? ";end"
      : "";
  if (!endMarker) return null;
  const parameterText = payload.slice(0, -endMarker.length);
  if (!parameterText) return null;

  const fields = new Map<string, string>();
  for (const part of parameterText.split(";")) {
    const separator = part.indexOf("=");
    if (separator <= 0) return null;
    const key = part.slice(0, separator);
    const fieldValue = part.slice(separator + 1);
    if (fields.has(key) || !fieldValue || /[\s\u0000-\u001f\u007f]/u.test(fieldValue))
      return null;
    fields.set(key, fieldValue);
  }

  const allowed = new Set([
    "scheme",
    "package",
    "action",
    "category",
    "S.browser_fallback_url",
  ]);
  if ([...fields.keys()].some((key) => !allowed.has(key))) return null;
  const scheme = fields.get("scheme");
  if (scheme !== "http" && scheme !== "https") return null;
  const packageId = fields.get("package") ?? null;
  if (
    packageId &&
    !ANDROID_BROWSER_PACKAGES.some((item) => item.id === packageId && item.id)
  )
    return null;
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
  if (
    value !== value.trim() ||
    /[\u0000-\u001f\u007f-\u009f\s\\]/u.test(value) ||
    !validPercentEncoding(value)
  )
    return null;

  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(value);
  if (!schemeMatch) return null;
  const scheme = schemeMatch[1].toLowerCase();
  let result: UniversalDestination | null = null;

  if (scheme === "http" || scheme === "https") {
    const detected = detectAppLink(value);
    if (!detected) return null;
    const normalized = detected.canonicalUrl;
    const url = new URL(normalized);
    const templateId =
      detected.recognized && detected.contentTypeId === "unknown"
        ? null
        : detected.templateId;
    result = {
      destination: normalized,
      destinationType: "web",
      scheme: "https",
      targetPlatform: null,
      templateId,
      requiresUserGesture: detected.recognized,
      hasAppRoute: detected.recognized,
      compatibilityNote: detected.recognized
        ? `${detected.appName} ${detected.contentType.toLowerCase()} link. App availability and universal-link association depend on the visitor's device.`
        : "Standard HTTPS web navigation.",
      ...(detected.appId === "whatsapp" && url.searchParams.has("text")
        ? {
            embeddedFallbackUrl:
              canonicalizeHttpsUrl(url.searchParams.get("text")) ?? undefined,
          }
        : {}),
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
      compatibilityNote:
        "Android browser intent. The target app may be missing or may not support this route.",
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
      compatibilityNote:
        "Chrome for iOS URI. Chrome must be installed and support the route.",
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
    try {
      recipient = decodeURIComponent(url.pathname);
    } catch {
      return null;
    }
    if (!emailPattern.test(recipient) || recipient.includes(",")) return null;
    const allowedParams = new Set(["subject", "body"]);
    const seen = new Set<string>();
    for (const [key, fieldValue] of url.searchParams) {
      if (
        !allowedParams.has(key.toLowerCase()) ||
        seen.has(key.toLowerCase()) ||
        /[\r\n\u0000]/u.test(fieldValue)
      )
        return null;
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
      compatibilityNote:
        "Opens a compatible mail composer. No message is sent automatically.",
    };
  } else if (scheme === "tel" || scheme === "sms" || scheme === "smsto") {
    const payload = value.slice(value.indexOf(":") + 1);
    if (
      payload.includes("?") ||
      payload.includes("#") ||
      !/^\+?[0-9().-]+$/.test(payload)
    )
      return null;
    const number = payload.replace(/[().-]/g, "");
    if (!/^\+?[1-9][0-9]{6,14}$/.test(number)) return null;
    result = {
      destination: value,
      destinationType: "system_uri",
      scheme,
      targetPlatform: null,
      templateId: scheme === "tel" ? "phone-dialer" : "sms-compose",
      requiresUserGesture: true,
      compatibilityNote:
        scheme === "tel"
          ? "Opens the dialer; it does not place a call."
          : "Opens a messaging handler; no message is sent automatically.",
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
      Array.from(url.searchParams.keys()).length !== 1 ||
      url.searchParams.getAll("domain").length !== 1 ||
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
      compatibilityNote:
        "Telegram app URI. Telegram must be installed and support this route.",
    };
  } else if (scheme === "viber") {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if (
      url.hostname !== "chat" ||
      url.pathname !== "" ||
      Array.from(url.searchParams.keys()).length !== 1 ||
      url.searchParams.getAll("number").length !== 1 ||
      url.hash ||
      url.username ||
      url.password ||
      url.port ||
      !url.searchParams.has("number")
    )
      return null;
    const phone = cleanPhone(url.searchParams.get("number"));
    if (!phone) return null;
    result = {
      destination: value,
      destinationType: "custom_uri",
      scheme,
      targetPlatform: null,
      templateId: "viber-chat",
      requiresUserGesture: true,
      compatibilityNote:
        "Viber chat URI. Native app handling is not device-tested; the configured fallback opens Viber's official website.",
    };
  } else if (scheme === "geo") {
    const match =
      /^geo:([+-]?(?:\d{1,2})(?:\.\d+)?),([+-]?(?:\d{1,3})(?:\.\d+)?)(?:\?q=([^#]*))?$/.exec(
        value,
      );
    if (!match) return null;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    )
      return null;
    if (match[3]) {
      if (match[3].includes("&")) return null;
      let label: string;
      try {
        label = decodeURIComponent(match[3]);
      } catch {
        return null;
      }
      if (!label || label.length > 100 || /[\r\n\u0000-\u001f]/u.test(label))
        return null;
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
      compatibilityNote:
        "Spotify track URI. Spotify must be installed or have a compatible handler.",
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
      Array.from(url.searchParams.keys()).length !== 1 ||
      url.searchParams.getAll("id").length !== 1 ||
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
    try {
      url = new URL(value);
    } catch {
      return null;
    }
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
  const requested = requestedTemplateId
    ? normalizeDetectedTemplateId(requestedTemplateId)
    : null;
  const forcedWebsite = requested === "website" && result.destinationType === "web";
  if (requested && requested !== result.templateId && requested !== "website") {
    const appId =
      result.destinationType === "web"
        ? detectAppLink(result.destination)?.appId
        : null;
    if (!appId || !isTemplateCompatibleWithApp(requested, appId)) return null;
    result.templateId = requested;
  } else if (requested === "website" && result.destinationType === "web") {
    result.templateId = "website";
  } else if (requested && requested !== result.templateId) {
    return null;
  }
  result.hasAppRoute =
    result.destinationType !== "web" ||
    (!forcedWebsite &&
      (result.templateId !== "website" ||
        Boolean(detectAppLink(result.destination)?.recognized)));
  result.requiresUserGesture = result.hasAppRoute;
  return result;
}

export function buildTemplateLink(
  templateId: string,
  values: Record<string, string>,
): TemplateBuildResult {
  // The chat generator has its own phone/message form; only normalize the legacy
  // share-link alias here. Detection/storage can still normalize the resulting URL.
  if (templateId !== "whatsapp-chat")
    templateId = normalizeDetectedTemplateId(templateId);
  const template = templateById.get(templateId);
  if (!template) return { ok: false, error: "Choose a supported link template." };
  const get = (id: string, max = 500) => cleanField(values[id] ?? "", max);
  const match = (id: string, max: number, pattern: RegExp) => {
    const value = get(id, max);
    return value && pattern.test(value) ? value : null;
  };
  let destination = "";
  let fallbackUrl: string | undefined;

  switch (templateId) {
    case "website": {
      const url = get("url", 2048);
      const parsed = url ? safeWebUrl(url) : null;
      if (!parsed)
        return { ok: false, error: "Enter a valid public HTTP or HTTPS URL." };
      destination = parsed.href;
      break;
    }
    case "android-browser-intent": {
      const input = get("url", 2048);
      const url = input ? safeWebUrl(input) : null;
      if (!url || url.hash)
        return { ok: false, error: "Enter an HTTP or HTTPS URL without a fragment." };
      const browser = values.browser ?? "com.android.chrome";
      if (
        browser &&
        !ANDROID_BROWSER_PACKAGES.some((item) => item.id === browser && item.id)
      )
        return { ok: false, error: "Choose an approved Android browser." };
      const fallback = get("fallbackUrl", 2048);
      if (fallback) {
        const parsedFallback = safeWebUrl(fallback, true);
        if (!parsedFallback)
          return { ok: false, error: "Fallback must be a valid public HTTPS URL." };
        fallbackUrl = parsedFallback.href;
      }
      const authorityAndPath = `${url.host}${url.pathname}${url.search}`;
      destination = `intent://${authorityAndPath}#Intent;scheme=${url.protocol.slice(0, -1)};${browser ? `package=${browser};` : ""}action=android.intent.action.VIEW;${fallbackUrl ? `S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};` : ""}end;`;
      break;
    }
    case "ios-chrome": {
      const input = get("url", 2048);
      const url = input ? safeWebUrl(input, true) : null;
      if (!url || url.hash)
        return { ok: false, error: "Enter an HTTPS URL without a fragment." };
      destination = `googlechromes://${url.host}${url.pathname}${url.search}`;
      break;
    }
    case "whatsapp-share-link": {
      const input = get("url", 2048);
      const parsed = input ? safeWebUrl(input, true) : null;
      if (!parsed)
        return { ok: false, error: "Enter a valid public HTTPS destination URL." };
      fallbackUrl = parsed.href;
      destination = `https://wa.me/?text=${encodeURIComponent(parsed.href)}`;
      break;
    }
    case "email-compose": {
      const recipient = get("recipient", 254);
      const subject = get("subject", 160) ?? "";
      const body = get("body", 500) ?? "";
      if (!recipient || !emailPattern.test(recipient))
        return { ok: false, error: "Enter one valid email address." };
      if (/[\r\n]/u.test(subject + body))
        return { ok: false, error: "Email fields cannot contain line breaks." };
      const query = new URLSearchParams();
      if (subject) query.set("subject", subject);
      if (body) query.set("body", body);
      destination = `mailto:${recipient}${query.size ? `?${query.toString()}` : ""}`;
      break;
    }
    case "phone-dialer":
    case "sms-compose": {
      const phone = cleanPhone(values.phone);
      if (!phone)
        return { ok: false, error: "Enter a valid international phone number." };
      destination = `${templateId === "phone-dialer" ? "tel" : "sms"}:${phone}`;
      break;
    }
    case "whatsapp-chat": {
      const phone = cleanPhone(values.phone)?.replace(/^\+/, "");
      if (!phone)
        return {
          ok: false,
          error: "Enter a valid WhatsApp phone number with country code.",
        };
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
      if (!username || !usernamePattern.test(username))
        return { ok: false, error: "Enter a valid public Telegram username." };
      destination =
        templateId === "telegram-profile"
          ? `https://t.me/${username}`
          : `tg://resolve?domain=${username}`;
      break;
    }
    case "google-maps-search":
    case "apple-maps-search": {
      const query = get("query", 180);
      if (!query) return { ok: false, error: "Enter a place or address." };
      destination =
        templateId === "google-maps-search"
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
          : `https://maps.apple.com/?q=${encodeURIComponent(query)}`;
      break;
    }
    case "android-geo": {
      const latitudeText = get("latitude", 16);
      const longitudeText = get("longitude", 16);
      const latitude = latitudeText === null ? Number.NaN : Number(latitudeText);
      const longitude = longitudeText === null ? Number.NaN : Number(longitudeText);
      if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
      )
        return { ok: false, error: "Enter valid latitude and longitude values." };
      const label = get("label", 100);
      destination = `geo:${latitude},${longitude}${label ? `?q=${encodeURIComponent(label)}` : ""}`;
      break;
    }
    case "spotify-track": {
      const id = get("trackId", 22);
      if (!id || !/^[A-Za-z0-9]{22}$/.test(id))
        return { ok: false, error: "Enter a 22-character Spotify track ID." };
      destination = `spotify:track:${id}`;
      break;
    }
    case "youtube-video": {
      const id = get("videoId", 11);
      if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id))
        return { ok: false, error: "Enter a valid 11-character YouTube video ID." };
      destination = `https://www.youtube.com/watch?v=${id}`;
      break;
    }
    case "play-store-listing": {
      const packageId = get("packageId", 180);
      if (!packageId || !packagePattern.test(packageId))
        return { ok: false, error: "Enter a valid Android package ID." };
      destination = `market://details?id=${packageId}`;
      break;
    }
    case "app-store-listing": {
      const appId = get("appId", 15);
      if (!appId || !/^[0-9]{5,15}$/.test(appId))
        return { ok: false, error: "Enter a valid numeric App Store ID." };
      destination = `itms-apps://itunes.apple.com/app/id${appId}`;
      break;
    }
    case "snapchat-profile": {
      const username = match("username", 32, /^[A-Za-z0-9._-]{3,32}$/);
      if (!username) return { ok: false, error: "Enter a valid Snapchat username." };
      destination = `https://www.snapchat.com/add/${encodeURIComponent(username)}`;
      break;
    }
    case "instagram-profile": {
      const username = match("username", 30, /^[A-Za-z0-9._]{1,30}$/);
      if (!username) return { ok: false, error: "Enter a valid Instagram username." };
      destination = `https://www.instagram.com/${encodeURIComponent(username)}/`;
      break;
    }
    case "instagram-post":
    case "instagram-reel": {
      const shortcode = match("shortcode", 20, /^[A-Za-z0-9_-]{5,20}$/);
      if (!shortcode) return { ok: false, error: "Enter a valid Instagram shortcode." };
      destination = `https://www.instagram.com/${templateId === "instagram-post" ? "p" : "reel"}/${encodeURIComponent(shortcode)}/`;
      break;
    }
    case "facebook-profile": {
      const username = match("username", 100, /^[A-Za-z0-9.]{3,100}$/);
      if (!username)
        return { ok: false, error: "Enter a valid Facebook username or page name." };
      destination = `https://www.facebook.com/${encodeURIComponent(username)}/`;
      break;
    }
    case "facebook-post": {
      const username = match("username", 100, /^[A-Za-z0-9.]{3,100}$/);
      const postId = match("postId", 40, /^[A-Za-z0-9_-]{5,40}$/);
      if (!username || !postId)
        return {
          ok: false,
          error: "Enter a valid Facebook page/profile name and post ID.",
        };
      destination = `https://www.facebook.com/${encodeURIComponent(username)}/posts/${encodeURIComponent(postId)}/`;
      break;
    }
    case "messenger-chat": {
      const username = match("username", 100, /^[A-Za-z0-9._-]{1,100}$/);
      if (!username)
        return { ok: false, error: "Enter a valid Messenger username or page name." };
      destination = `https://m.me/${encodeURIComponent(username)}`;
      break;
    }
    case "tiktok-profile": {
      const username = match("username", 24, /^[A-Za-z0-9._]{2,24}$/);
      if (!username) return { ok: false, error: "Enter a valid TikTok username." };
      destination = `https://www.tiktok.com/@${encodeURIComponent(username)}`;
      break;
    }
    case "tiktok-video": {
      const username = match("username", 24, /^[A-Za-z0-9._]{2,24}$/);
      const videoId = match("videoId", 25, /^[0-9]{10,25}$/);
      if (!username || !videoId)
        return { ok: false, error: "Enter a valid TikTok username and video ID." };
      destination = `https://www.tiktok.com/@${encodeURIComponent(username)}/video/${videoId}`;
      break;
    }
    case "x-profile": {
      const username = match("username", 15, /^[A-Za-z0-9_]{1,15}$/);
      if (!username) return { ok: false, error: "Enter a valid X username." };
      destination = `https://x.com/${username}`;
      break;
    }
    case "x-post": {
      const postId = match("postId", 25, /^[0-9]{5,25}$/);
      if (!postId) return { ok: false, error: "Enter a valid X post ID." };
      destination = `https://x.com/i/status/${postId}`;
      break;
    }
    case "linkedin-profile":
    case "linkedin-company": {
      const slug = match("slug", 100, /^[A-Za-z0-9-]{3,100}$/);
      if (!slug) return { ok: false, error: "Enter a valid LinkedIn public slug." };
      destination = `https://www.linkedin.com/${templateId === "linkedin-profile" ? "in" : "company"}/${slug}/`;
      break;
    }
    case "discord-user": {
      const userId = match("userId", 20, /^[0-9]{17,20}$/);
      if (!userId) return { ok: false, error: "Enter a valid Discord user ID." };
      destination = `https://discord.com/users/${userId}`;
      break;
    }
    case "discord-invite": {
      const inviteCode = match("inviteCode", 32, /^[A-Za-z0-9-]{2,32}$/);
      if (!inviteCode)
        return { ok: false, error: "Enter a valid Discord invite code." };
      destination = `https://discord.gg/${inviteCode}`;
      break;
    }
    case "reddit-profile": {
      const username = match("username", 21, /^[A-Za-z0-9_-]{3,21}$/);
      if (!username) return { ok: false, error: "Enter a valid Reddit username." };
      destination = `https://www.reddit.com/user/${username}/`;
      break;
    }
    case "reddit-community": {
      const subreddit = match("subreddit", 21, /^[A-Za-z0-9_]{3,21}$/);
      if (!subreddit) return { ok: false, error: "Enter a valid subreddit name." };
      destination = `https://www.reddit.com/r/${subreddit}/`;
      break;
    }
    case "reddit-post": {
      const postId = match("postId", 12, /^[A-Za-z0-9]{5,12}$/);
      if (!postId) return { ok: false, error: "Enter a valid Reddit post ID." };
      destination = `https://www.reddit.com/comments/${postId}/`;
      break;
    }
    case "pinterest-profile": {
      const username = match("username", 30, /^[A-Za-z0-9_-]{1,30}$/);
      if (!username) return { ok: false, error: "Enter a valid Pinterest username." };
      destination = `https://www.pinterest.com/${username}/`;
      break;
    }
    case "pinterest-pin": {
      const pinId = match("pinId", 20, /^[0-9]{6,20}$/);
      if (!pinId) return { ok: false, error: "Enter a valid Pinterest pin ID." };
      destination = `https://www.pinterest.com/pin/${pinId}/`;
      break;
    }
    case "signal-chat": {
      const phone = cleanPhone(values.phone);
      if (!phone)
        return { ok: false, error: "Enter a valid international phone number." };
      destination = `https://signal.me/#p/${phone}`;
      break;
    }
    case "viber-chat": {
      const phone = cleanPhone(values.phone);
      if (!phone)
        return { ok: false, error: "Enter a valid international phone number." };
      destination = `viber://chat?number=${encodeURIComponent(phone)}`;
      fallbackUrl = "https://www.viber.com/";
      break;
    }
    case "netflix-title": {
      const titleId = match("titleId", 12, /^[0-9]{5,12}$/);
      if (!titleId) return { ok: false, error: "Enter a valid Netflix title ID." };
      destination = `https://www.netflix.com/title/${titleId}`;
      break;
    }
    case "twitch-channel": {
      const channel = match("channel", 25, /^[A-Za-z0-9_]{4,25}$/);
      if (!channel) return { ok: false, error: "Enter a valid Twitch channel name." };
      destination = `https://www.twitch.tv/${channel}`;
      break;
    }
    case "soundcloud-profile": {
      const username = match("username", 40, /^[A-Za-z0-9_-]{2,40}$/);
      if (!username)
        return { ok: false, error: "Enter a valid SoundCloud creator slug." };
      destination = `https://soundcloud.com/${username}`;
      break;
    }
    case "soundcloud-track": {
      const username = match("username", 40, /^[A-Za-z0-9_-]{2,40}$/);
      const track = match("track", 80, /^[A-Za-z0-9_-]{2,80}$/);
      if (!username || !track)
        return { ok: false, error: "Enter valid SoundCloud creator and track slugs." };
      destination = `https://soundcloud.com/${username}/${track}`;
      break;
    }
    case "waze-navigation": {
      const latitudeText = get("latitude", 16);
      const longitudeText = get("longitude", 16);
      const latitude = latitudeText === null ? Number.NaN : Number(latitudeText);
      const longitude = longitudeText === null ? Number.NaN : Number(longitudeText);
      if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
      )
        return { ok: false, error: "Enter valid latitude and longitude values." };
      const url = new URL("https://waze.com/ul");
      url.searchParams.set("ll", `${latitude},${longitude}`);
      url.searchParams.set("navigate", "yes");
      url.searchParams.set("zoom", "17");
      const label = get("label", 100);
      if (label) url.searchParams.set("q", label);
      destination = url.href;
      break;
    }
    case "uber-destination": {
      const latitudeText = get("latitude", 16);
      const longitudeText = get("longitude", 16);
      const latitude = latitudeText === null ? Number.NaN : Number(latitudeText);
      const longitude = longitudeText === null ? Number.NaN : Number(longitudeText);
      if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
      )
        return { ok: false, error: "Enter valid destination coordinates." };
      const url = new URL("https://m.uber.com/ul/");
      url.searchParams.set("action", "setPickup");
      url.searchParams.set("dropoff[latitude]", String(latitude));
      url.searchParams.set("dropoff[longitude]", String(longitude));
      const label = get("label", 100);
      if (label) url.searchParams.set("dropoff[nickname]", label);
      destination = url.href;
      break;
    }
    case "zoom-meeting": {
      const meetingId = match("meetingId", 12, /^[0-9]{9,12}$/);
      if (!meetingId) return { ok: false, error: "Enter a valid Zoom meeting ID." };
      destination = `https://zoom.us/j/${meetingId}`;
      break;
    }
    case "teams-chat": {
      const email = get("email", 254);
      if (!email || !emailPattern.test(email))
        return { ok: false, error: "Enter a valid Teams recipient email." };
      const url = new URL("https://teams.microsoft.com/l/chat/0/0");
      url.searchParams.set("users", email);
      destination = url.href;
      break;
    }
    case "slack-channel": {
      const workspace = match("workspace", 50, /^[A-Za-z0-9-]{2,50}$/);
      const channelId = match("channelId", 32, /^[A-Za-z0-9]{6,32}$/);
      if (!workspace || !channelId)
        return { ok: false, error: "Enter a valid Slack workspace and channel ID." };
      destination = `https://${workspace}.slack.com/archives/${channelId}`;
      break;
    }
    case "notion-page": {
      const pageUrl = get("pageUrl", 2048);
      const parsed = pageUrl ? safeWebUrl(pageUrl, true) : null;
      const host = parsed?.hostname.toLowerCase().replace(/^www\./, "") ?? "";
      if (!parsed || !(host === "notion.so" || host.endsWith(".notion.site")))
        return { ok: false, error: "Enter a public HTTPS Notion page URL." };
      destination = parsed.href;
      break;
    }
    case "amazon-product": {
      const asin = match("asin", 10, /^[A-Z0-9]{10}$/i);
      if (!asin) return { ok: false, error: "Enter a valid 10-character Amazon ASIN." };
      destination = `https://www.amazon.com/dp/${asin.toUpperCase()}`;
      break;
    }
    case "steam-app": {
      const appId = match("appId", 12, /^[0-9]{1,12}$/);
      if (!appId) return { ok: false, error: "Enter a valid Steam app ID." };
      destination = `https://store.steampowered.com/app/${appId}/`;
      break;
    }
    case "steam-profile": {
      const vanity = match("vanity", 32, /^[A-Za-z0-9_-]{2,32}$/);
      if (!vanity)
        return { ok: false, error: "Enter a valid Steam profile vanity name." };
      destination = `https://steamcommunity.com/id/${vanity}/`;
      break;
    }
    default:
      return { ok: false, error: "This link template is not enabled." };
  }

  const inspection = inspectUniversalDestination(destination, templateId);
  if (!inspection)
    return { ok: false, error: "The generated link did not pass validation." };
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

export function templateByIdValue(
  templateId: string | null | undefined,
): LinkTemplate | undefined {
  return templateId
    ? templateById.get(normalizeDetectedTemplateId(templateId))
    : undefined;
}

export function contentTypeLabelForDestination(
  destination: string,
  templateId?: string | null,
): string {
  const detected = detectAppLink(destination);
  if (detected?.recognized) return detected.contentType;
  const normalizedTemplateId = templateId
    ? normalizeDetectedTemplateId(templateId)
    : null;
  const appId = normalizedTemplateId ? getAppIdForTemplate(normalizedTemplateId) : null;
  if (appId && normalizedTemplateId) {
    const contentType = getAppContentTypes(appId).find(
      (item) => item.templateId === normalizedTemplateId,
    );
    if (contentType) return getContentTypeLabel(appId, contentType.id);
  }
  const template = templateByIdValue(templateId);
  return template?.name ?? "Web page";
}

export function appNameForDestination(
  destination: string,
  templateId?: string | null,
): string {
  const detected = detectAppLink(destination);
  if (detected?.recognized) return detected.appName;
  const normalizedTemplateId = templateId
    ? normalizeDetectedTemplateId(templateId)
    : null;
  const appId = normalizedTemplateId ? getAppIdForTemplate(normalizedTemplateId) : null;
  if (appId) return getAppDisplayName(appId);
  const inspected = inspectUniversalDestination(destination, templateId);
  if (!inspected) return templateByIdValue(templateId)?.name ?? "Compatible app";

  if (inspected.scheme === "intent") {
    const parsed = parseAndroidIntent(destination);
    return (
      ANDROID_BROWSER_PACKAGES.find((item) => item.id === (parsed?.packageId ?? ""))
        ?.name ?? "Default browser"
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
    viber: "Viber",
  };
  const templateNames: Record<string, string> = {
    "whatsapp-chat": "WhatsApp",
    "whatsapp-in-app-browser": "WhatsApp",
    "whatsapp-share-link": "WhatsApp",
    "telegram-profile": "Telegram",
    "google-maps-search": "Google Maps",
    "apple-maps-search": "Apple Maps",
    "youtube-video": "YouTube",
    "play-store-listing": "Google Play",
    "app-store-listing": "Apple App Store",
    "ios-chrome": "Google Chrome",
  };
  const template = templateByIdValue(inspected.templateId ?? templateId);
  const brandNames: Partial<Record<BrandIconName, string>> = {
    snapchat: "Snapchat",
    instagram: "Instagram",
    facebook: "Facebook",
    messenger: "Messenger",
    tiktok: "TikTok",
    x: "X",
    linkedin: "LinkedIn",
    discord: "Discord",
    reddit: "Reddit",
    pinterest: "Pinterest",
    signal: "Signal",
    viber: "Viber",
    netflix: "Netflix",
    twitch: "Twitch",
    soundcloud: "SoundCloud",
    waze: "Waze",
    uber: "Uber",
    zoom: "Zoom",
    teams: "Microsoft Teams",
    slack: "Slack",
    notion: "Notion",
    amazon: "Amazon",
    steam: "Steam",
    whatsapp: "WhatsApp",
    telegram: "Telegram",
    spotify: "Spotify",
    youtube: "YouTube",
    "google-play": "Google Play",
    "app-store": "Apple App Store",
  };
  return (
    templateNames[inspected.templateId ?? ""] ??
    knownNames[inspected.scheme] ??
    (template?.brandIcon ? brandNames[template.brandIcon] : undefined) ??
    template?.name ??
    "Compatible app"
  );
}
