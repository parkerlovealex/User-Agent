import type {
  ClientHints,
  DetectionResult,
  DetectionSignal,
  DeviceSignal,
  TrafficSignal,
} from "./collection-types";

type BrowserMatch = { name: string; version: string | null };
type OsMatch = { name: string; version: string | null };

function versionFrom(userAgent: string, expression: RegExp): string | null {
  return expression.exec(userAgent)?.[1] ?? null;
}

function browserFromUserAgent(userAgent: string): BrowserMatch | null {
  const patterns: Array<[RegExp, string]> = [
    [/Edg(?:A|iOS)?\/([\d.]+)/i, "Microsoft Edge"],
    [/OPR\/([\d.]+)/i, "Opera"],
    [/SamsungBrowser\/([\d.]+)/i, "Samsung Internet"],
    [/UCBrowser\/([\d.]+)/i, "UC Browser"],
    [/YaBrowser\/([\d.]+)/i, "Yandex Browser"],
    [/DuckDuckGo\/([\d.]+)/i, "DuckDuckGo"],
    [/FxiOS\/([\d.]+)/i, "Firefox"],
    [/Firefox\/([\d.]+)/i, "Firefox"],
    [/CriOS\/([\d.]+)/i, "Chrome"],
    [/Chrome\/([\d.]+)/i, "Chrome"],
    [/Version\/([\d.]+).*Safari/i, "Safari"],
  ];

  for (const [expression, name] of patterns) {
    const version = versionFrom(userAgent, expression);
    if (version) return { name, version };
  }

  if (/AppleWebKit/i.test(userAgent)) {
    return { name: "WebKit WebView", version: null };
  }
  return null;
}

function browserFromHints(hints: ClientHints | null): BrowserMatch | null {
  const brands = hints?.fullVersionList.length
    ? hints.fullVersionList
    : (hints?.brands ?? []);
  const priorities: Array<[RegExp, string]> = [
    [/Microsoft Edge/i, "Microsoft Edge"],
    [/Opera/i, "Opera"],
    [/Brave/i, "Brave"],
    [/Google Chrome/i, "Chrome"],
    [/Chromium/i, "Chromium"],
    [/Firefox/i, "Firefox"],
  ];

  for (const [expression, name] of priorities) {
    const match = brands.find((brand) => expression.test(brand.brand));
    if (match) return { name, version: match.version };
  }
  return null;
}

function detectBrowser(userAgent: string, hints: ClientHints | null): DetectionSignal {
  const fromUa = browserFromUserAgent(userAgent);
  const fromHints = browserFromHints(hints);
  if (fromUa && fromHints && fromUa.name === fromHints.name) {
    return signal(fromHints.name, fromHints.version, 98, "combined");
  }
  if (fromUa) return signal(fromUa.name, fromUa.version, 92, "user-agent");
  if (fromHints) return signal(fromHints.name, fromHints.version, 90, "client-hints");
  return signal(null, null, 0, "unavailable");
}

function osFromUserAgent(userAgent: string): OsMatch | null {
  const patterns: Array<[RegExp, string]> = [
    [/Windows NT ([\d.]+)/i, "Windows"],
    [/Android[ /-]?([\d.]+)?/i, "Android"],
    [/(?:iPhone OS|CPU OS) ([\d_]+)/i, "iOS"],
    [/Mac OS X ([\d_]+)/i, "macOS"],
    [/CrOS [^ ]+ ([\d.]+)/i, "ChromeOS"],
    [/Ubuntu/i, "Ubuntu"],
    [/Linux/i, "Linux"],
  ];

  for (const [expression, name] of patterns) {
    const version = versionFrom(userAgent, expression);
    if (expression.test(userAgent)) {
      return { name, version: version?.replace(/_/g, ".") ?? null };
    }
  }
  return null;
}

function normalizePlatform(platform: string): string {
  const value = platform.toLowerCase();
  if (value.includes("windows")) return "Windows";
  if (value.includes("android")) return "Android";
  if (value.includes("ios")) return "iOS";
  if (value.includes("mac")) return "macOS";
  if (value.includes("chrome")) return "ChromeOS";
  if (value.includes("linux")) return "Linux";
  return platform;
}

function detectOs(userAgent: string, hints: ClientHints | null): DetectionSignal {
  if (hints?.platform) {
    const name = normalizePlatform(hints.platform);
    return signal(name, hints.platformVersion, 97, "client-hints");
  }
  const match = osFromUserAgent(userAgent);
  return match
    ? signal(match.name, match.version, 88, "user-agent")
    : signal(null, null, 0, "unavailable");
}

function detectDevice(userAgent: string, hints: ClientHints | null): DeviceSignal {
  const tablet = /iPad|Tablet/i.test(userAgent);
  const mobileUa = /iPhone|iPod|Mobile/i.test(userAgent);
  const androidTablet = /Android/i.test(userAgent) && !/Mobile/i.test(userAgent);
  const model = hints?.model || detectModel(userAgent);
  const vendor = detectVendor(model ?? "", userAgent);

  if (tablet || androidTablet) {
    return { type: "Tablet", vendor, model, confidence: 90, source: "user-agent" };
  }
  if (hints?.mobile === true || mobileUa) {
    const source = hints?.mobile === true ? "client-hints" : "user-agent";
    const confidence = hints?.mobile === true ? 96 : 88;
    return { type: "Mobile", vendor, model, confidence, source };
  }
  if (hints?.mobile === false) {
    return { type: "Desktop", vendor, model, confidence: 96, source: "client-hints" };
  }
  if (/Windows NT|Macintosh|X11|CrOS/i.test(userAgent)) {
    return { type: "Desktop", vendor, model, confidence: 78, source: "user-agent" };
  }
  return {
    type: null,
    vendor: null,
    model: null,
    confidence: 0,
    source: "unavailable",
  };
}

function detectModel(userAgent: string): string | null {
  const patterns = [
    /\b(iPhone(?:\s+\w+)?)\b/i,
    /\b(iPad)\b/i,
    /\b(Pixel\s?[\w-]*)\b/i,
    /\b(SM-[A-Z0-9-]+)\b/i,
  ];
  for (const expression of patterns) {
    const match = expression.exec(userAgent);
    if (match?.[1]) return match[1];
  }
  return null;
}

function detectVendor(model: string, userAgent: string): string | null {
  const value = `${model} ${userAgent}`;
  if (/iPhone|iPad|iPod|Macintosh/i.test(value)) return "Apple";
  if (/Pixel/i.test(value)) return "Google";
  if (/SM-|Samsung/i.test(value)) return "Samsung";
  return null;
}

function detectApp(userAgent: string): DetectionSignal {
  const apps: Array<[RegExp, string]> = [
    [/Instagram/i, "Instagram"],
    [/MessengerForiOS/i, "Messenger"],
    [/FBAN|FBAV|FB_IAB|FB4A|FB4B/i, "Facebook"],
    [/Telegram/i, "Telegram"],
    [/TikTok/i, "TikTok"],
    [/LinkedInApp/i, "LinkedIn"],
    [/Snapchat/i, "Snapchat"],
    [/WhatsApp/i, "WhatsApp"],
    [/Pinterest/i, "Pinterest"],
    [/Twitter for|TwitterApp/i, "X"],
  ];

  for (const [expression, name] of apps) {
    if (expression.test(userAgent)) return signal(name, null, 96, "user-agent");
  }
  return signal(null, null, 0, "unavailable");
}

function detectTraffic(userAgent: string, headers: Headers): TrafficSignal {
  const linkPreview = [
    /facebookexternalhit|facebot/i,
    /twitterbot|telegrambot/i,
    /slackbot|discordbot|linkedinbot/i,
    /pinterestbot|skypeuripreview|embedly/i,
    /redditbot|vkshare|quora link preview/i,
  ];
  const whatsappPreview =
    /whatsapp/i.test(userAgent) && !/(Mozilla|AppleWebKit|Chrome)/i.test(userAgent);
  if (whatsappPreview || linkPreview.some((expression) => expression.test(userAgent))) {
    return {
      classification: "link_preview",
      confidence: 98,
      reason: "preview_user_agent",
    };
  }

  const bots = [
    /googlebot|bingbot|duckduckbot|baiduspider|yandexbot/i,
    /bot|crawler|spider|headlesschrome|phantomjs/i,
    /curl\/|wget\/|python-requests|go-http-client/i,
    /uptime|monitoring|pagespeed|lighthouse/i,
  ];
  if (bots.some((expression) => expression.test(userAgent))) {
    return { classification: "bot", confidence: 96, reason: "automated_user_agent" };
  }

  if (!userAgent) {
    return { classification: "unknown", confidence: 10, reason: "missing_user_agent" };
  }
  const mode = headers.get("sec-fetch-mode");
  const user = headers.get("sec-fetch-user");
  if (mode === "navigate" && user === "?1") {
    return { classification: "human", confidence: 88, reason: "browser_navigation" };
  }
  return browserFromUserAgent(userAgent)
    ? { classification: "human", confidence: 62, reason: "browser_user_agent" }
    : { classification: "unknown", confidence: 10, reason: "unrecognized_user_agent" };
}

function signal(
  name: string | null,
  version: string | null,
  confidence: number,
  source: DetectionSignal["source"],
): DetectionSignal {
  return { name, version, confidence, source };
}

export function detectClient(
  userAgent: string,
  hints: ClientHints | null,
  headers: Headers,
): DetectionResult {
  const browser = detectBrowser(userAgent, hints);
  const os = detectOs(userAgent, hints);
  const device = detectDevice(userAgent, hints);
  const inAppBrowser = detectApp(userAgent);
  const traffic = detectTraffic(userAgent, headers);

  return {
    browser,
    os,
    device,
    inAppBrowser,
    traffic,
    confidence: {
      browser: browser.confidence,
      os: os.confidence,
      device: device.confidence,
      inAppBrowser: inAppBrowser.confidence,
      traffic: traffic.confidence,
    },
  };
}
