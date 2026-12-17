const TRACKING_KEYS = new Set([
  "fbclid",
  "gclid",
  "dclid",
  "msclkid",
  "yclid",
  "srsltid",
  "igshid",
  "mibextid",
  "igsh",
  "si",
  "feature",
  "ref_src",
  "mc_cid",
  "mc_eid",
  "tt_from",
  "social_sharing",
  "share_id",
  "share_iid",
  "share_app_id",
  "sender_device",
  "sender_web_id",
  "is_copy_url",
  "is_from_webapp",
  "web_id",
  "checksum",
  "tracking_id",
  "spm",
  "scid",
  "cvid",
  "ocid",
  "trk",
  "trkinfo",
]);

const HOST_ALIASES = Object.freeze({
  "www.youtube.com": "youtube.com",
  "m.youtube.com": "youtube.com",
  "music.youtube.com": "youtube.com",
  "www.instagram.com": "instagram.com",
  "m.instagram.com": "instagram.com",
  "www.facebook.com": "facebook.com",
  "m.facebook.com": "facebook.com",
  "fb.com": "facebook.com",
  "www.tiktok.com": "tiktok.com",
  "mobile.twitter.com": "x.com",
  "www.twitter.com": "x.com",
  "twitter.com": "x.com",
  "www.x.com": "x.com",
  "www.linkedin.com": "linkedin.com",
  "www.reddit.com": "reddit.com",
  "old.reddit.com": "reddit.com",
  "www.pinterest.com": "pinterest.com",
  "www.snapchat.com": "snapchat.com",
  "www.twitch.tv": "twitch.tv",
  "www.soundcloud.com": "soundcloud.com",
  "www.netflix.com": "netflix.com",
  "www.amazon.com": "amazon.com",
  "www.discord.com": "discord.com",
  "www.whatsapp.com": "whatsapp.com",
  "www.signal.me": "signal.me",
  "telegram.me": "t.me",
  "www.t.me": "t.me",
  "www.zoom.us": "zoom.us",
  "www.notion.so": "notion.so",
  "www.waze.com": "waze.com",
});

const APP_LINK_REGISTRY = Object.freeze([
  {
    id: "youtube",
    name: "YouTube",
    hosts: ["youtube.com", "youtu.be"],
    shortHosts: ["youtu.be"],
    androidPackage: "com.google.android.youtube",
    contentTypes: [
      { id: "video", label: "Video", templateId: "youtube-video" },
      { id: "channel", label: "Channel", templateId: null },
      { id: "playlist", label: "Playlist", templateId: null },
    ],
  },
  {
    id: "tiktok",
    name: "TikTok",
    hosts: ["tiktok.com", "vm.tiktok.com", "vt.tiktok.com"],
    shortHosts: ["vm.tiktok.com", "vt.tiktok.com"],
    androidPackage: "com.zhiliaoapp.musically",
    contentTypes: [
      { id: "video", label: "Video", templateId: "tiktok-video" },
      { id: "profile", label: "Profile", templateId: "tiktok-profile" },
      { id: "share", label: "Share link", templateId: "tiktok-video" },
    ],
  },
  {
    id: "facebook",
    name: "Facebook",
    hosts: ["facebook.com", "fb.watch"],
    shortHosts: ["fb.watch", "l.facebook.com"],
    androidPackage: "com.facebook.katana",
    contentTypes: [
      { id: "post", label: "Post", templateId: "facebook-post" },
      { id: "video", label: "Video or reel", templateId: "facebook-post" },
      { id: "profile", label: "Profile", templateId: "facebook-profile" },
      { id: "page", label: "Page", templateId: "facebook-profile" },
      { id: "share", label: "Share link", templateId: "facebook-post" },
    ],
  },
  {
    id: "messenger",
    name: "Messenger",
    hosts: ["m.me", "messenger.com"],
    androidPackage: "com.facebook.orca",
    contentTypes: [
      { id: "message", label: "Message or chat", templateId: "messenger-chat" },
      { id: "share", label: "Share link", templateId: "messenger-chat" },
    ],
  },
  {
    id: "instagram",
    name: "Instagram",
    hosts: ["instagram.com"],
    shortHosts: ["l.instagram.com"],
    androidPackage: "com.instagram.android",
    contentTypes: [
      { id: "reel", label: "Reel", templateId: "instagram-reel" },
      { id: "post", label: "Post", templateId: "instagram-post" },
      { id: "profile", label: "Profile", templateId: "instagram-profile" },
    ],
  },
  {
    id: "x",
    name: "X",
    hosts: ["x.com", "t.co"],
    shortHosts: ["t.co"],
    androidPackage: "com.twitter.android",
    contentTypes: [
      { id: "post", label: "Post", templateId: "x-post" },
      { id: "profile", label: "Profile", templateId: "x-profile" },
      { id: "share", label: "Share link", templateId: "x-post" },
    ],
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    hosts: ["linkedin.com", "lnkd.in"],
    shortHosts: ["lnkd.in"],
    androidPackage: "com.linkedin.android",
    contentTypes: [
      { id: "profile", label: "Profile", templateId: "linkedin-profile" },
      { id: "company", label: "Company page", templateId: "linkedin-company" },
      { id: "post", label: "Post", templateId: "linkedin-company" },
      { id: "share", label: "Share link", templateId: "linkedin-company" },
    ],
  },
  {
    id: "telegram",
    name: "Telegram",
    hosts: ["t.me"],
    androidPackage: "org.telegram.messenger",
    contentTypes: [
      {
        id: "channel",
        label: "Channel or public post",
        templateId: "telegram-profile",
      },
      { id: "profile", label: "Profile", templateId: "telegram-profile" },
      { id: "message", label: "Message link", templateId: "telegram-profile" },
      { id: "share", label: "Share link", templateId: "telegram-profile" },
    ],
  },
  {
    id: "whatsapp",
    name: "WhatsApp",
    hosts: ["wa.me", "whatsapp.com", "chat.whatsapp.com"],
    androidPackage: "com.whatsapp",
    contentTypes: [
      {
        id: "message",
        label: "Chat or message link",
        templateId: "whatsapp-share-link",
      },
      { id: "group", label: "Group invite", templateId: "whatsapp-share-link" },
      { id: "channel", label: "Channel", templateId: "whatsapp-share-link" },
      { id: "share", label: "Share link", templateId: "whatsapp-share-link" },
    ],
  },
  {
    id: "discord",
    name: "Discord",
    hosts: ["discord.com", "discord.gg"],
    androidPackage: "com.discord",
    contentTypes: [
      { id: "invite", label: "Server invite", templateId: "discord-invite" },
      { id: "profile", label: "User profile", templateId: "discord-user" },
      { id: "message", label: "Channel or message", templateId: "discord-invite" },
    ],
  },
  {
    id: "reddit",
    name: "Reddit",
    hosts: ["reddit.com", "redd.it"],
    shortHosts: ["redd.it"],
    androidPackage: "com.reddit.frontpage",
    contentTypes: [
      { id: "post", label: "Post", templateId: "reddit-post" },
      { id: "community", label: "Community", templateId: "reddit-community" },
      { id: "profile", label: "Profile", templateId: "reddit-profile" },
    ],
  },
  {
    id: "pinterest",
    name: "Pinterest",
    hosts: ["pinterest.com", "pin.it"],
    shortHosts: ["pin.it"],
    androidPackage: "com.pinterest",
    contentTypes: [
      { id: "pin", label: "Pin", templateId: "pinterest-pin" },
      { id: "profile", label: "Profile", templateId: "pinterest-profile" },
      { id: "share", label: "Share link", templateId: "pinterest-pin" },
    ],
  },
  {
    id: "snapchat",
    name: "Snapchat",
    hosts: ["snapchat.com"],
    androidPackage: "com.snapchat.android",
    contentTypes: [{ id: "profile", label: "Profile", templateId: "snapchat-profile" }],
  },
  {
    id: "signal",
    name: "Signal",
    hosts: ["signal.me"],
    androidPackage: "org.thoughtcrime.securesms",
    contentTypes: [
      { id: "share", label: "Signal share link", templateId: "signal-chat" },
      { id: "message", label: "Contact link", templateId: "signal-chat" },
    ],
  },
  {
    id: "viber",
    name: "Viber",
    hosts: ["invite.viber.com"],
    androidPackage: "com.viber.voip",
    contentTypes: [{ id: "invite", label: "Chat invite", templateId: "viber-chat" }],
  },
  {
    id: "spotify",
    name: "Spotify",
    hosts: ["open.spotify.com"],
    androidPackage: "com.spotify.music",
    contentTypes: [
      { id: "track", label: "Track", templateId: "spotify-track" },
      { id: "album", label: "Album", templateId: "spotify-track" },
      { id: "playlist", label: "Playlist", templateId: "spotify-track" },
      { id: "artist", label: "Artist", templateId: "spotify-track" },
      { id: "episode", label: "Episode", templateId: "spotify-track" },
      { id: "show", label: "Show", templateId: "spotify-track" },
    ],
  },
  {
    id: "twitch",
    name: "Twitch",
    hosts: ["twitch.tv"],
    androidPackage: "tv.twitch.android.app",
    contentTypes: [
      { id: "channel", label: "Channel", templateId: "twitch-channel" },
      { id: "video", label: "Video", templateId: "twitch-channel" },
      { id: "clip", label: "Clip", templateId: "twitch-channel" },
    ],
  },
  {
    id: "soundcloud",
    name: "SoundCloud",
    hosts: ["soundcloud.com"],
    androidPackage: "com.soundcloud.android",
    contentTypes: [
      { id: "track", label: "Track", templateId: "soundcloud-track" },
      { id: "profile", label: "Profile", templateId: "soundcloud-profile" },
    ],
  },
  {
    id: "netflix",
    name: "Netflix",
    hosts: ["netflix.com"],
    androidPackage: "com.netflix.mediaclient",
    contentTypes: [
      { id: "title", label: "Film or series", templateId: "netflix-title" },
    ],
  },
  {
    id: "google-maps",
    name: "Google Maps",
    hosts: ["google.com", "maps.google.com", "maps.app.goo.gl"],
    shortHosts: ["maps.app.goo.gl"],
    androidPackage: "com.google.android.apps.maps",
    contentTypes: [
      { id: "place", label: "Place or location", templateId: "google-maps-search" },
      { id: "directions", label: "Directions", templateId: "google-maps-search" },
    ],
  },
  {
    id: "apple-maps",
    name: "Apple Maps",
    hosts: ["maps.apple.com"],
    contentTypes: [
      { id: "place", label: "Place or location", templateId: "apple-maps-search" },
      { id: "directions", label: "Directions", templateId: "apple-maps-search" },
    ],
  },
  {
    id: "waze",
    name: "Waze",
    hosts: ["waze.com"],
    androidPackage: "com.waze",
    contentTypes: [
      {
        id: "navigation",
        label: "Navigation destination",
        templateId: "waze-navigation",
      },
    ],
  },
  {
    id: "uber",
    name: "Uber",
    hosts: ["m.uber.com", "uber.com"],
    androidPackage: "com.ubercab",
    contentTypes: [
      { id: "destination", label: "Ride destination", templateId: "uber-destination" },
    ],
  },
  {
    id: "zoom",
    name: "Zoom",
    hosts: ["zoom.us"],
    androidPackage: "us.zoom.videomeetings",
    contentTypes: [{ id: "meeting", label: "Meeting", templateId: "zoom-meeting" }],
  },
  {
    id: "microsoft-teams",
    name: "Microsoft Teams",
    hosts: ["teams.microsoft.com"],
    androidPackage: "com.microsoft.teams",
    contentTypes: [{ id: "chat", label: "Chat or meeting", templateId: "teams-chat" }],
  },
  {
    id: "slack",
    name: "Slack",
    hosts: ["slack.com"],
    androidPackage: "com.Slack",
    contentTypes: [{ id: "channel", label: "Channel", templateId: "slack-channel" }],
  },
  {
    id: "notion",
    name: "Notion",
    hosts: ["notion.so", "notion.site"],
    androidPackage: "notion.id",
    contentTypes: [{ id: "page", label: "Page", templateId: "notion-page" }],
  },
  {
    id: "amazon",
    name: "Amazon",
    hosts: ["amazon.com"],
    androidPackage: "com.amazon.mShop.android.shopping",
    contentTypes: [{ id: "product", label: "Product", templateId: "amazon-product" }],
  },
  {
    id: "steam",
    name: "Steam",
    hosts: ["store.steampowered.com", "steamcommunity.com"],
    androidPackage: "com.valvesoftware.android.steam.community",
    contentTypes: [
      { id: "app", label: "Store app", templateId: "steam-app" },
      { id: "profile", label: "Profile", templateId: "steam-profile" },
    ],
  },
]);

const LEGACY_TEMPLATE_IDS = Object.freeze({
  "whatsapp-in-app-browser": "whatsapp-share-link",
  "whatsapp-chat": "whatsapp-share-link",
});
const IOS_SCHEME_FALLBACK_ALLOWLIST = Object.freeze({});

function normalizeHost(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/u, "");
  return HOST_ALIASES[host] ?? host;
}

function validHost(host) {
  if (
    !host ||
    host.length > 253 ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  )
    return false;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/u.test(host) || host.includes(":")) return false;
  return host
    .split(".")
    .every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/iu.test(label));
}

function isTrackingKey(key) {
  const lower = key.toLowerCase();
  return lower.startsWith("utm_") || TRACKING_KEYS.has(lower);
}

function normalizeInput(value) {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 4096 ||
    /[\u0000-\u0020\\\u007f]/u.test(value)
  )
    return null;
  let candidate = value.trim();
  if (!/^[a-z][a-z0-9+.-]*:/iu.test(candidate)) candidate = `https://${candidate}`;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    !validHost(url.hostname)
  )
    return null;
  if (
    url.port &&
    !(
      (url.protocol === "https:" && url.port === "443") ||
      (url.protocol === "http:" && url.port === "80")
    )
  )
    return null;
  url.protocol = "https:";
  url.port = "";
  url.hostname = normalizeHost(url.hostname);
  return url;
}

export function canonicalizeHttpsUrl(value) {
  const url = normalizeInput(value);
  if (!url) return null;
  const host = url.hostname;
  if (host === "youtu.be") {
    const videoId = url.pathname.split("/").filter(Boolean)[0] ?? "";
    if (/^[A-Za-z0-9_-]{11}$/u.test(videoId)) {
      const canonical = new URL("https://youtube.com/watch");
      canonical.searchParams.set("v", videoId);
      for (const [key, item] of url.searchParams)
        if (!isTrackingKey(key)) canonical.searchParams.append(key, item);
      return canonical.href;
    }
  }
  if (host === "twitter.com") url.hostname = "x.com";
  for (const key of [...url.searchParams.keys()]) {
    if (isTrackingKey(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/u, "");
  const normalizedHost = normalizeHost(url.hostname);
  url.hostname = normalizedHost;
  if (
    normalizedHost !== "signal.me" &&
    !(normalizedHost === "reddit.com" && /^#t[13]_/iu.test(url.hash))
  )
    url.hash = "";
  return url.href;
}

function appHostMatches(app, host) {
  return (
    app.hosts.some((domain) => host === domain || host.endsWith(`.${domain}`)) ||
    Boolean(app.shortHosts?.includes(host))
  );
}

function appForHost(host) {
  return APP_LINK_REGISTRY.find((app) => appHostMatches(app, host)) ?? null;
}

function contentMatch(app, url) {
  const host = url.hostname;
  const path = url.pathname;
  const decodePart = (value) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };
  const parts = path.split("/").filter(Boolean).map(decodePart);
  const first = parts[0] ?? "";
  const second = parts[1] ?? "";
  const third = parts[2] ?? "";
  const match = (id, contentId = null) => {
    const item = app.contentTypes.find((type) => type.id === id);
    return item ? { ...item, contentId } : null;
  };
  switch (app.id) {
    case "youtube": {
      const id =
        url.searchParams.get("v") ??
        (["shorts", "embed", "live"].includes(first) ? second : null);
      if (id && /^[A-Za-z0-9_-]{11}$/u.test(id)) return match("video", id);
      if (first === "playlist") return match("playlist", url.searchParams.get("list"));
      if (["channel", "c", "user"].includes(first) && second)
        return match("channel", second);
      if (first.startsWith("@")) return match("channel", first);
      return null;
    }
    case "tiktok":
      if (/^@[\w.]+$/u.test(first) && second === "video" && /^\d+$/u.test(third))
        return match("video", third);
      if (/^@[\w.]+$/u.test(first)) return match("profile", first.slice(1));
      if (app.shortHosts?.includes(host) && first) return match("share", first);
      return null;
    case "facebook":
      if (host === "fb.watch") return match("video", first || null);
      if (host === "l.facebook.com" && first)
        return match("share", url.searchParams.get("u") ?? first);
      if (first === "reel" && second) return match("video", second);
      if (first === "watch" && url.searchParams.get("v"))
        return match("video", url.searchParams.get("v"));
      if (parts.length >= 3 && ["posts", "videos"].includes(second))
        return match(second === "videos" ? "video" : "post", third);
      if (first === "share" && second) return match("share", third || second);
      if (first === "pages" && second) return match("page", third || second);
      if (/^[A-Za-z0-9.]+$/u.test(first)) return match("profile", first);
      return null;
    case "messenger":
      if (first === "t" && second) return match("message", second);
      if (first && /^[A-Za-z0-9._-]+$/u.test(first)) return match("message", first);
      return null;
    case "instagram":
      if (host === "l.instagram.com" && first)
        return match("share", url.searchParams.get("u") ?? first);
      if (first === "p" && second) return match("post", second);
      if (first === "reel" && second) return match("reel", second);
      if (/^@[\w.]+$/u.test(first)) return match("profile", first.slice(1));
      if (
        first &&
        !["explore", "accounts", "direct", "stories", "share"].includes(first) &&
        /^[A-Za-z0-9._]+$/u.test(first)
      )
        return match("profile", first);
      return null;
    case "x":
      if (first === "i" && second === "status" && third) return match("post", third);
      if (second === "status" && /^\d+$/u.test(second === "status" ? third : ""))
        return match("post", third);
      if (host === "t.co" && first) return match("share", first);
      if (first && /^[A-Za-z0-9_]{1,15}$/u.test(first)) return match("profile", first);
      return null;
    case "linkedin":
      if (first === "in" && second) return match("profile", second);
      if (first === "company" && second) return match("company", second);
      if (path.includes("/feed/update/") || path.includes("/posts/"))
        return match("post", parts.at(-1) ?? null);
      if (host === "lnkd.in" && first) return match("share", first);
      return null;
    case "telegram":
      if (first === "s" && second)
        return match("channel", `${second}/${third || ""}`.replace(/\/$/u, ""));
      if (first === "joinchat" && second) return match("share", second);
      if (first.startsWith("+") && first.length > 2) return match("share", first);
      if (first && /^[A-Za-z0-9_]{5,32}$/u.test(first))
        return parts.length > 1
          ? match("channel", `${first}/${second}`)
          : match("channel", first);
      return null;
    case "whatsapp":
      if (host === "chat.whatsapp.com" && first) return match("group", first);
      if (host === "whatsapp.com" && first === "channel" && second)
        return match("channel", second);
      if (host === "api.whatsapp.com" && first === "send")
        return match("message", url.searchParams.get("phone"));
      if (host === "wa.me" && first && /^\d{8,15}$/u.test(first))
        return match("message", first);
      if (url.searchParams.has("text")) return match("share", null);
      return match("share", first || null);
    case "discord":
      if (host === "discord.gg" && first) return match("invite", first);
      if (first === "invite" && second) return match("invite", second);
      if (first === "users" && second) return match("profile", second);
      if (first === "channels" && parts.length >= 3)
        return match("message", parts.slice(1).join("/"));
      return null;
    case "reddit":
      if (first === "user" && second) return match("profile", second);
      if (first === "r" && second && parts[2] === "comments" && parts[3])
        return match("post", parts[3]);
      if (first === "r" && second) return match("community", second);
      if (host === "redd.it" && first) return match("post", first);
      return null;
    case "pinterest":
      if (first === "pin" && second) return match("pin", second);
      if (host === "pin.it" && first) return match("share", first);
      if (first) return match("profile", first);
      return null;
    case "snapchat":
      if (first === "add" && second) return match("profile", second);
      return null;
    case "signal": {
      const phone = url.hash.match(/^#p\/(\+?\d{7,15})$/u)?.[1];
      return phone ? match("share", phone) : null;
    }
    case "viber":
      return match("invite", first || null);
    case "spotify":
      if (
        parts.length >= 2 &&
        ["track", "album", "playlist", "artist", "episode", "show"].includes(first)
      )
        return match(first, second);
      return null;
    case "twitch":
      if (host === "clips.twitch.tv" && first) return match("clip", first);
      if (first === "videos" && second) return match("video", second);
      if (first === "clip" && second) return match("clip", second);
      if (first && /^[A-Za-z0-9_]{4,25}$/u.test(first)) return match("channel", first);
      return null;
    case "soundcloud":
      if (first && second) return match("track", `${first}/${second}`);
      if (first) return match("profile", first);
      return null;
    case "netflix":
      if (first === "title" && second) return match("title", second);
      return null;
    case "google-maps":
      if (host.endsWith("google.com") && path.startsWith("/maps/dir"))
        return match(
          "directions",
          url.searchParams.get("destination") ??
            url.searchParams.get("daddr") ??
            url.searchParams.get("destination_place_id"),
        );
      if (host.endsWith("google.com") && path.startsWith("/maps"))
        return match(
          "place",
          url.searchParams.get("query") ??
            url.searchParams.get("q") ??
            parts.slice(1).join("/"),
        );
      if (host === "maps.app.goo.gl" && first) return match("place", first);
      return null;
    case "apple-maps":
      if (url.searchParams.has("daddr") || url.pathname.startsWith("/directions"))
        return match(
          "directions",
          url.searchParams.get("daddr") ?? url.searchParams.get("ll"),
        );
      return url.searchParams.has("q") || url.searchParams.has("ll")
        ? match("place", url.searchParams.get("q") ?? url.searchParams.get("ll"))
        : null;
    case "waze":
      return path === "/ul" && url.searchParams.has("ll")
        ? match("navigation", url.searchParams.get("ll"))
        : null;
    case "uber":
      return path.startsWith("/ul/") || url.searchParams.has("action")
        ? match("destination", url.searchParams.get("dropoff[latitude]") ?? null)
        : null;
    case "zoom":
      return first === "j" && second ? match("meeting", second) : null;
    case "microsoft-teams":
      return path.startsWith("/l/")
        ? match("chat", url.searchParams.get("users") ?? parts.slice(1).join("/"))
        : null;
    case "slack":
      return path.startsWith("/archives/") || path === "/app_redirect"
        ? match("channel", url.searchParams.get("channel") ?? second)
        : null;
    case "notion":
      return parts.length ? match("page", parts.at(-1)) : null;
    case "amazon":
      if (first === "dp" && second) return match("product", second);
      if (first === "gp" && second === "product" && third)
        return match("product", third);
      return null;
    case "steam":
      if (host === "store.steampowered.com" && first === "app" && second)
        return match("app", second);
      if (host === "steamcommunity.com" && first === "id" && second)
        return match("profile", second);
      return null;
    default:
      return null;
  }
}

export function getAppContentTypes(appId) {
  const app = APP_LINK_REGISTRY.find((item) => item.id === appId);
  return app
    ? app.contentTypes.map(({ id, label, templateId }) => ({ id, label, templateId }))
    : [];
}

export function getAppIdForTemplate(templateId) {
  const normalized = LEGACY_TEMPLATE_IDS[templateId] ?? templateId;
  for (const app of APP_LINK_REGISTRY) {
    if (app.contentTypes.some((type) => type.templateId === normalized)) return app.id;
  }
  return null;
}

export function normalizeDetectedTemplateId(templateId) {
  return LEGACY_TEMPLATE_IDS[templateId] ?? templateId;
}

export function isTemplateCompatibleWithApp(templateId, appId) {
  const normalized = normalizeDetectedTemplateId(templateId);
  const app = APP_LINK_REGISTRY.find((item) => item.id === appId);
  return Boolean(
    app && app.contentTypes.some((type) => type.templateId === normalized),
  );
}

export function detectAppLink(value) {
  const canonicalUrl = canonicalizeHttpsUrl(value);
  if (!canonicalUrl) return null;
  const url = new URL(canonicalUrl);
  const app = appForHost(url.hostname);
  if (!app) {
    return {
      recognized: false,
      appId: null,
      appName: "Website",
      contentTypeId: "web-page",
      contentType: "Web page",
      contentId: null,
      templateId: "website",
      canonicalUrl,
      supportedContentTypes: [],
    };
  }
  const content = contentMatch(app, url);
  return {
    recognized: true,
    appId: app.id,
    appName: app.name,
    contentTypeId: content?.id ?? "unknown",
    contentType: content?.label ?? "Unclassified app link",
    contentId: content?.contentId ?? null,
    templateId: content ? content.templateId : null,
    canonicalUrl,
    supportedContentTypes: getAppContentTypes(app.id),
  };
}

export function buildAndroidIntentUrl(canonicalUrl, appId) {
  const safeCanonical = canonicalizeHttpsUrl(canonicalUrl);
  const app = APP_LINK_REGISTRY.find((item) => item.id === appId);
  if (
    !safeCanonical ||
    !app?.androidPackage ||
    !/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/u.test(app.androidPackage)
  )
    return safeCanonical;
  const url = new URL(safeCanonical);
  if (!appHostMatches(app, url.hostname)) return safeCanonical;
  if (url.hash) return safeCanonical;
  const authorityAndPath = `${url.host}${url.pathname}${url.search}`;
  return `intent://${authorityAndPath}#Intent;scheme=https;package=${app.androidPackage};action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(safeCanonical)};end;`;
}

export function buildIosRoute(canonicalUrl, appId) {
  const universalLink = canonicalizeHttpsUrl(canonicalUrl);
  if (!universalLink) return null;
  const app = APP_LINK_REGISTRY.find((item) => item.id === appId);
  const fallbackScheme = app ? IOS_SCHEME_FALLBACK_ALLOWLIST[app.id] : null;
  return {
    universalLink,
    customSchemeFallback: fallbackScheme
      ? `${fallbackScheme}://${new URL(universalLink).host}${new URL(universalLink).pathname}${new URL(universalLink).search}`
      : null,
  };
}

export function ownerSafeDestination(value, fallback = null) {
  const canonical = canonicalizeHttpsUrl(value);
  if (canonical) return canonical;
  const safeFallback = canonicalizeHttpsUrl(fallback);
  return safeFallback ?? "HTTPS destination unavailable";
}

export function getAppDisplayName(appId) {
  return APP_LINK_REGISTRY.find((app) => app.id === appId)?.name ?? "Website";
}

export function getContentTypeLabel(appId, contentTypeId) {
  const app = APP_LINK_REGISTRY.find((item) => item.id === appId);
  return (
    app?.contentTypes.find((type) => type.id === contentTypeId)?.label ?? "Share link"
  );
}

export function getAppRegistrySummary() {
  return APP_LINK_REGISTRY.map((app) => ({
    id: app.id,
    name: app.name,
    contentTypes: app.contentTypes.map(({ id, label }) => ({ id, label })),
  }));
}
