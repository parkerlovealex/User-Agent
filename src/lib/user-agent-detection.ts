import type { Observations } from "./collection-validation";
import { mergeClientHints } from "./client-hints";
import { observation as obs, type FieldName, type Evidence } from "./device-fields";

const browserPatterns: Array<[string, RegExp]> = [
  ["Microsoft Edge", /\b(?:Edg(?:A|iOS)?|Edge)\/([\d.]+)/i],
  ["Opera", /\b(?:OPR|OPiOS|OPT)\/([\d.]+)/i],
  ["Samsung Internet", /\bSamsungBrowser\/([\d.]+)/i],
  ["UC Browser", /\bUCBrowser\/([\d.]+)/i],
  ["Yandex Browser", /\bYaBrowser\/([\d.]+)/i],
  ["DuckDuckGo", /\bDuckDuckGo\/([\d.]+)/i],
  ["Firefox", /\b(?:FxiOS|Firefox)\/([\d.]+)/i],
  ["Chromium", /\bChromium\/([\d.]+)/i],
  ["Chrome", /\b(?:CriOS|Chrome)\/([\d.]+)/i],
  ["Safari", /\bVersion\/([\d.]+).*Safari\//i],
];
const brandNames: Record<string, string> = {
  "Microsoft Edge": "Microsoft Edge",
  Opera: "Opera",
  Brave: "Brave",
  "Samsung Internet": "Samsung Internet",
  "Google Chrome": "Chrome",
  Chromium: "Chromium",
  "Android WebView": "Android WebView",
};
const apps: Array<[string, RegExp, RegExp]> = [
  [
    "Messenger",
    /\b(?:MessengerForiOS|MessengerLite|FBAN\/(?:Messenger|Orca)|FB_IAB\/(?:MESSENGER|Orca))/i,
    /(?:FBAV\/|MessengerForiOS[ /])([\d.]+)/i,
  ],
  ["Instagram", /\bInstagram\b/i, /\bInstagram[ /]([\d.]+)/i],
  [
    "Facebook",
    /\b(?:FBAN\/(?:FB4A|FBIOS|FBLite|FB4B)|FB_IAB\/(?:FB4A|FBIOS))/i,
    /\bFBAV\/([\d.]+)/i,
  ],
  [
    "WhatsApp",
    /\b(?:WhatsApp(?:\/|\s|$)|WA4A\/)/i,
    /\b(?:WhatsApp[ /]|WA4A\/)([\d.]+)/i,
  ],
  [
    "Telegram",
    /\bTelegram(?:-Android|-iOS)?\b/i,
    /\bTelegram(?:-Android|-iOS)?[ /]([\d.]+)/i,
  ],
  [
    "TikTok",
    /\bTikTok\b|\b(?:musical_ly|trill)_[\d.]+/i,
    /\b(?:TikTok[ /]|musical_ly_|trill_)([\d.]+)/i,
  ],
  ["Snapchat", /\bSnapchat\b/i, /\bSnapchat[ /]([\d.]+)/i],
  [
    "X",
    /\b(?:Twitter(?:Android|App| for (?:iPhone|iPad|Android))|Twitter\/|XApp\/)/i,
    /\b(?:Twitter(?:Android|App)?|XApp)[ /]([\d.]+)/i,
  ],
  ["LinkedIn", /\bLinkedInApp\b/i, /\bLinkedInApp[ /]([\d.]+)/i],
  ["Pinterest", /\bPinterest\b/i, /\bPinterest[ /](?:for \w+\/)?([\d.]+)/i],
  ["LINE", /\bLine\/[\d.]+/i, /\bLine\/([\d.]+)/i],
];
function detectBrowser(
  ua: string,
  source: string,
  data: Observations,
  merged: ReturnType<typeof mergeClientHints>,
) {
  const { hints, sources } = merged;
  const match = browserPatterns.find(([, regex]) => regex.test(ua));
  const uaName = match?.[0] ?? null,
    uaVersion = match?.[1].exec(ua)?.[1] ?? null;
  const brands = [...hints.fullVersionList, ...hints.brands];
  const named = Object.entries(brandNames).find(
    ([brand]) => brand !== "Chromium" && brands.some((item) => item.brand === brand),
  );
  const generic = brands.some((item) => item.brand === "Chromium");
  const namedUa = uaName && !["Chrome", "Chromium"].includes(uaName);
  // A generic Chromium brand is shared by several browsers. A named UA marker wins.
  const name =
    data.brave === true
      ? "Brave"
      : namedUa
        ? uaName
        : (named?.[1] ?? (generic ? "Chromium" : uaName));
  const full = hints.fullVersionList.find((b) => brandNames[b.brand] === name);
  const low = hints.brands.find((b) => brandNames[b.brand] === name);
  const nameSource =
    data.brave === true
      ? "navigator.brave.isBrave()"
      : namedUa
        ? source
        : full
          ? sources.fullVersionList
          : low
            ? sources.brands
            : source;
  const ver =
    full?.version ?? (name === uaName ? uaVersion : null) ?? low?.version ?? null;
  const verSource = full
    ? sources.fullVersionList
    : name === uaName && uaVersion
      ? source
      : sources.brands;
  return {
    browser_name: obs(
      name,
      nameSource ?? source,
      name === "Chrome" && !full && !low && !/CriOS/.test(ua),
    ),
    browser_version: obs(
      ver,
      verSource ?? source,
      !!ver && (!ver.includes(".") || (!full && /^\d+\.0\.0\.0$/.test(ver))),
    ),
  };
}
function osFromUa(ua: string): [string | null, string | null] {
  const patterns: Array<[string, RegExp]> = [
    ["Windows", /Windows NT ([\d.]+)/i],
    ["Android", /\bAndroid\b(?:[ /-]([\d.]+))?/i],
    ["iPadOS", /iPad.*?CPU OS ([\d_]+)/i],
    ["iOS", /(?:iPhone OS|CPU OS) ([\d_]+)/i],
    ["ChromeOS", /CrOS [^ ]+ ([\d.]+)/i],
    ["macOS", /Mac OS X[ /]([\d_]+)/i],
    ["Linux", /\bLinux\b/i],
  ];
  for (const [name, re] of patterns) {
    const m = re.exec(ua);
    if (m) return [name, m[1]?.replaceAll("_", ".") ?? null];
  }
  return [null, null];
}
function uaModel(ua: string) {
  const explicit = ua.match(/\bFBDV\/([A-Za-z0-9,._-]{2,80})/i)?.[1];
  if (explicit) return explicit;
  const known = ua
    .match(/\b(SM-[a-z0-9-]+|Pixel [\w +.-]+?)(?= Build\/|[;)/]|$)/i)?.[1]
    ?.trim();
  if (known) return known;
  const build = ua
    .match(
      /\bAndroid [^;)]+;(?:\s*[a-z]{2}[-_][A-Z]{2};)?\s*([^;()]{2,100}?)\s+Build\//,
    )?.[1]
    ?.trim();
  return build && !/^(?:K|Mobile|Tablet|wv|[a-z]{2}[-_][a-z]{2})$/i.test(build)
    ? build
    : null;
}
export function detectClient(headers: Headers, data: Observations) {
  const headerUa = headers.get("user-agent");
  const ua = headerUa || data.ua || "",
    us = headerUa ? "User-Agent header" : "navigator.userAgent";
  const merged = mergeClientHints(data.hints, headers),
    { hints, sources } = merged;
  const [uaOs, uaOsVersion] = osFromUa(ua);
  const ios = /iPhone|iPod|iPad/.test(ua) || hints.platform === "iOS";
  const os =
    (hints.platform === "iOS" && uaOs === "iPadOS" ? "iPadOS" : hints.platform) ?? uaOs;
  const osSource = sources.platform ?? us;
  const version =
    hints.platformVersion ?? (!hints.platform || os === uaOs ? uaOsVersion : null);
  const modelHint =
    hints.model && !/^(?:K|unknown|generic|iPhone|iPad)$/i.test(hints.model)
      ? hints.model
      : null;
  const parsedModel = uaModel(ua);
  const model =
    modelHint ??
    (parsedModel && !/^(iPhone|iPad|K|unknown)$/i.test(parsedModel)
      ? parsedModel
      : null);
  const ms = modelHint ? (sources.model ?? "Client Hints") : us;
  const family = /\biPad\b/i.test(ua)
    ? "iPad"
    : /\biPhone\b/i.test(ua)
      ? "iPhone"
      : /\biPod\b/i.test(ua)
        ? "iPod"
        : null;
  const vendor = /^SM-/i.test(model ?? "")
    ? "Samsung"
    : /^Pixel\b/i.test(model ?? "")
      ? "Google"
      : family || /^(?:iPhone|iPad)\d+,/i.test(model ?? "")
        ? "Apple"
        : /\bMacintosh\b/.test(ua)
          ? "Apple"
          : null;
  const form = hints.formFactors.find((f) =>
    ["Tablet", "Mobile", "Desktop"].includes(f),
  );
  const ambiguousMac = /Macintosh/.test(ua) && (data.touch ?? 0) > 1;
  const category =
    form ??
    (/iPad|Tablet/i.test(ua)
      ? "Tablet"
      : hints.mobile === true || /iPhone|iPod|\bMobile\b/i.test(ua)
        ? "Mobile"
        : !ambiguousMac &&
            os !== "Android" &&
            /\b(?:Windows NT|Macintosh|X11|CrOS)\b/.test(ua)
          ? "Desktop"
          : null);
  const archToken = /\b(?:x86_64|amd64|x64)\b/i.test(ua)
    ? ["x86", "64"]
    : /\b(?:arm64|aarch64)\b/i.test(ua)
      ? ["arm", "64"]
      : /\bi[3-6]86\b/i.test(ua)
        ? ["x86", "32"]
        : null;
  const memHeader = ["sec-ch-device-memory", "device-memory"].find((key) => {
    const raw = headers.get(key);
    if (!raw || !/^\d+(?:\.\d+)?$/.test(raw)) return false;
    const value = Number(raw);
    return value >= 0.125 && value <= 1024 && Number.isInteger(Math.log2(value));
  });
  // Facebook explicitly exposes these tokens on some embedded clients. A browser
  // brand (for example Samsung Internet) is never used as hardware evidence.
  const explicitMaker = ua.match(/\bFBMF\/([^;\]\p{Cc}]{1,80})/iu)?.[1].trim();
  const explicitBrand = ua.match(/\bFBBD\/([^;\]\p{Cc}]{1,80})/iu)?.[1].trim();
  const app = /Mozilla\/|AppleWebKit\/|Gecko\//i.test(ua)
    ? apps.find(([, regex]) => regex.test(ua))
    : undefined;
  const androidView =
    /;\s*wv\)/i.test(ua) ||
    [...hints.brands, ...hints.fullVersionList].some(
      (b) => b.brand === "Android WebView",
    );
  const iosView =
    ios &&
    /AppleWebKit\//.test(ua) &&
    !/(?:Safari\/|CriOS\/|FxiOS\/|EdgiOS\/|OPiOS\/)/i.test(ua);
  const webview = androidView ? "Android WebView" : iosView ? "iOS WebView" : null;
  const webSource =
    androidView && !/;\s*wv\)/i.test(ua)
      ? ((hints.brands.some((b) => b.brand === "Android WebView")
          ? sources.brands
          : sources.fullVersionList) ?? us)
      : us;
  const engine = /\bEdge\//.test(ua)
    ? "EdgeHTML"
    : /Gecko\/\d/.test(ua) && !/like Gecko/i.test(ua)
      ? "Gecko"
      : /AppleWebKit\//.test(ua) && (ios || !/(?:Chrome|Chromium)\//.test(ua))
        ? "WebKit"
        : /(?:Chrome|Chromium)\//.test(ua) && /AppleWebKit\//.test(ua)
          ? "Blink"
          : null;
  const fields: Record<FieldName, Evidence> = {
    raw_user_agent: obs(ua, us),
    ...detectBrowser(ua, us, data, merged),
    browser_engine: obs(engine, us, true),
    application_name: obs(app?.[0] ?? null, us),
    application_version: obs(app?.[2].exec(ua)?.[1] ?? null, us),
    in_app_browser: obs(
      app || webview ? true : null,
      app ? us : webSource,
      !app && iosView,
    ),
    webview: obs(webview, webSource, iosView),
    operating_system: obs(os, osSource, ambiguousMac && !hints.platform),
    operating_system_version: obs(
      version,
      sources.platformVersion ?? us,
      !!version &&
        (os === "Windows" ||
          (!hints.platformVersion && ["Android", "macOS"].includes(os ?? ""))),
    ),
    device_type: obs(
      category,
      form
        ? (sources.formFactors ?? us)
        : hints.mobile === true && category === "Mobile"
          ? (sources.mobile ?? us)
          : us,
      !form && category === "Desktop",
    ),
    device_platform: obs(
      hints.platform ?? data.platform,
      sources.platform ?? "navigator.platform",
    ),
    mobile: obs(
      hints.mobile ?? (/\bMobile\b/.test(ua) ? true : null),
      sources.mobile ?? us,
      hints.mobile === null,
    ),
    device_family: obs(family, us),
    device_model: obs(model, ms),
    manufacturer: obs(
      explicitMaker ?? vendor,
      explicitMaker ? us : vendor === "Google" || vendor === "Samsung" ? ms : us,
      !explicitMaker,
    ),
    device_brand: obs(
      explicitBrand ?? vendor,
      explicitBrand ? us : vendor === "Google" || vendor === "Samsung" ? ms : us,
      !explicitBrand,
    ),
    touchscreen: obs(
      data.touch === null ? null : data.touch > 0,
      "navigator.maxTouchPoints",
    ),
    touch_points: obs(data.touch, "navigator.maxTouchPoints"),
    device_memory_estimate: obs(
      data.memory ?? (memHeader ? Number(headers.get(memHeader)) : null),
      data.memory !== null ? "navigator.deviceMemory" : (memHeader ?? ""),
      true,
    ),
    logical_cpu_cores: obs(data.cores, "navigator.hardwareConcurrency"),
    architecture: obs(
      hints.architecture ?? archToken?.[0] ?? null,
      sources.architecture ?? us,
      !hints.architecture,
    ),
    bitness: obs(
      hints.bitness ?? archToken?.[1] ?? null,
      sources.bitness ?? us,
      !hints.bitness,
    ),
    screen_width: obs(data.screenWidth, "screen.width"),
    screen_height: obs(data.screenHeight, "screen.height"),
    available_screen_width: obs(data.availableWidth, "screen.availWidth"),
    available_screen_height: obs(data.availableHeight, "screen.availHeight"),
    viewport_width: obs(data.viewportWidth, "window.innerWidth"),
    viewport_height: obs(data.viewportHeight, "window.innerHeight"),
    device_pixel_ratio: obs(data.dpr, "window.devicePixelRatio"),
    screen_orientation: obs(data.orientation, "screen.orientation.type"),
    color_depth: obs(data.depth, "screen.colorDepth"),
  };
  return { fields, hints, hintSources: sources };
}
