import { createHmac } from "node:crypto";
import { mergeClientHints } from "./client-hints";
import type { Observations } from "./collection-validation";

export const DEVICE_FINGERPRINT_VERSION = "v1";
export type RiskLevel = "Low" | "Medium" | "High" | "Critical";
export type TrafficHistory = {
  fingerprintHour: number;
  ipHour: number;
  rapid: boolean;
  returning: boolean;
  tokenValid?: boolean;
  payloadTampered?: boolean;
};
export type TrustAssessment = {
  score: number;
  level: RiskLevel;
  positiveReasons: string[];
  negativeReasons: string[];
  explanation: string;
};

// Change the fingerprint version before changing its inputs or canonicalization.
function normal(value: string | null | undefined) {
  return value?.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase() || null;
}
function osFamily(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/android/i.test(value)) return "android";
  if (/iphone|ipad|ipod|^ios$/i.test(value)) return "ios";
  if (/windows|^win(32|64)/i.test(value)) return "windows";
  if (/cros|chrome\s?os/i.test(value)) return "chromeos";
  if (/macintosh|mac os|macos|macintel/i.test(value)) return "macos";
  return /linux|x11/i.test(value) ? "linux" : null;
}
// Do not split a device solely on a renderer driver or API revision.
function rendererFamily(value: string | null | undefined) {
  return (
    normal(value)
      ?.replace(
        /\b(?:driver|opengl(?: es)?|mesa|vulkan|direct3d|d3d|llvm)\s*v?\d+(?:\.\d+)*/g,
        " ",
      )
      .replace(/\b\d+\.\d+\.\d+(?:\.\d+)*\b/g, " ")
      .replace(/\s+/g, " ")
      .trim() || null
  );
}
export function fingerprintFor(data: Observations, headers: Headers, secret: string) {
  const { hints } = mergeClientHints(data.hints, headers);
  const signals = {
    os: osFamily(hints.platform) ?? osFamily(data.platform),
    model: normal(hints.model),
    architecture: normal(hints.architecture),
    bitness: normal(hints.bitness),
    cores: data.cores,
    memory: data.memory,
    touch: data.touch,
    gpu: rendererFamily(data.webgl),
  };
  const groups = [
    signals.os,
    signals.model,
    signals.architecture ?? signals.bitness,
    signals.cores ?? signals.memory,
    signals.touch,
    signals.gpu,
  ];
  const enough =
    groups.filter((v) => v !== null).length >= 3 &&
    (signals.cores !== null ||
      signals.memory !== null ||
      signals.model !== null ||
      signals.gpu !== null);
  // Fixed object order, explicit nulls and a per-installation, domain-separated key.
  const hash = enough
    ? createHmac("sha256", secret)
        .update(
          "smartlink-device\0" +
            DEVICE_FINGERPRINT_VERSION +
            "\0" +
            JSON.stringify(signals),
        )
        .digest("hex")
    : null;
  return { hash, version: DEVICE_FINGERPRINT_VERSION, signals };
}
export const trustPolicy = {
  start: 56,
  low: 75,
  medium: 50,
  high: 25,
  rapidSeconds: 10,
  fingerprintPerHour: 12,
  ipPerHour: 40,
  comparableBrowser: 7,
  comparablePlatform: 6,
  display: 5,
  apis: 4,
  returning: 4,
  frequency: 4,
  completeness: 5,
  automation: 28,
  browserMismatch: 16,
  platformMismatch: 14,
  geometry: 12,
  locale: 5,
  rapid: 8,
  fingerprintVolume: 16,
  ipVolume: 12,
  softwareGpu: 10,
  conflictingPayload: 15,
  invalidPayload: 40,
  invalidToken: 40,
} as const;
function family(ua: string) {
  const match =
    /\b(Edg(?:e|A|iOS)?|OPR|FxiOS|Firefox|(?:Headless)?Chrome|Chromium|CriOS|Version)\/(\d+)/i.exec(
      ua,
    );
  // UA strings for Edge and Opera also advertise Chrome.
  const preferred = /\b(Edg(?:e|A|iOS)?|OPR)\/(\d+)/i.exec(ua) ?? match;
  if (!preferred) return null;
  const token = preferred[1].toLowerCase();
  const name = token.startsWith("edg")
    ? "edge"
    : token === "opr"
      ? "opera"
      : /firefox|fxios/.test(token)
        ? "firefox"
        : token === "version"
          ? "safari"
          : "chromium";
  return { name, major: preferred[2] };
}
function uaHintMatch(
  ua: string,
  brands: { brand: string; version: string }[],
): boolean | null {
  const browser = family(ua);
  if (!browser) return null;
  const recognized = brands.flatMap((b) => {
    const name = /edge/i.test(b.brand)
      ? "edge"
      : /opera/i.test(b.brand)
        ? "opera"
        : /chrom(e|ium)|brave|webview/i.test(b.brand)
          ? "chromium"
          : /firefox/i.test(b.brand)
            ? "firefox"
            : /safari/i.test(b.brand)
              ? "safari"
              : null;
    return name ? [{ name, major: b.version.split(".")[0] }] : [];
  });
  if (!recognized.length) return null;
  const specific = recognized.find((b) => b.name === "edge" || b.name === "opera");
  if (specific)
    return browser.name === specific.name && browser.major === specific.major;
  const match = recognized.find((b) => b.name === browser.name);
  if (match) return match.major === browser.major;
  if (
    ["edge", "opera"].includes(browser.name) &&
    recognized.some((b) => b.name === "chromium")
  )
    return null;
  return false;
}
function compatibleOs(left: string, right: string, touch: number | null) {
  const pair = [left, right];
  return (
    left === right ||
    (pair.includes("linux") &&
      (pair.includes("android") || pair.includes("chromeos"))) ||
    (pair.includes("macos") && pair.includes("ios") && (touch ?? 0) > 1)
  );
}
function timezoneConflict(data: Observations) {
  if (!data.timezone || data.timezoneOffset == null) return false;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: data.timezone,
      timeZoneName: "longOffset",
    }).formatToParts(new Date());
    const label = parts.find((p) => p.type === "timeZoneName")?.value;
    if (label === "GMT") return data.timezoneOffset !== 0;
    const m = /^GMT([+-])(\d{2}):(\d{2})$/.exec(label ?? "");
    return m
      ? data.timezoneOffset !==
          (m[1] === "-" ? 1 : -1) * (Number(m[2]) * 60 + Number(m[3]))
      : false;
  } catch {
    return true;
  }
}
export function assessTrust(
  data: Observations,
  headers: Headers,
  history: TrafficHistory,
): TrustAssessment {
  const w = trustPolicy;
  let score: number = w.start;
  const positiveReasons: string[] = [],
    negativeReasons: string[] = [];
  const positive = (points: number, reason: string) => {
    score += points;
    positiveReasons.push(reason);
  };
  const negative = (points: number, reason: string) => {
    score -= points;
    negativeReasons.push(reason);
  };
  if (history.tokenValid === false)
    negative(w.invalidToken, "Invalid, expired or reused visit proof");
  if (history.payloadTampered) negative(w.invalidPayload, "Payload failed validation");
  if (history.tokenValid !== false && !history.payloadTampered) {
    const ua = headers.get("user-agent") ?? data.ua ?? "";
    const { hints } = mergeClientHints(data.hints, headers);
    if (
      data.webdriver === true ||
      data.headless === true ||
      /headless(chrome)?|phantomjs/i.test(ua)
    )
      negative(w.automation, "Automation reported by browser");
    const browserMatch = uaHintMatch(
      ua,
      hints.fullVersionList.length ? hints.fullVersionList : hints.brands,
    );
    if (browserMatch === true)
      positive(w.comparableBrowser, "Browser signature agrees with Client Hints");
    if (browserMatch === false)
      negative(w.browserMismatch, "Browser signature conflicts with Client Hints");
    const platforms = [
      osFamily(ua),
      osFamily(hints.platform),
      osFamily(data.platform),
    ].filter((s): s is string => !!s);
    if (platforms.length > 1) {
      if (platforms.some((a) => platforms.some((b) => !compatibleOs(a, b, data.touch))))
        negative(
          w.platformMismatch,
          "Reported platform conflicts with operating system",
        );
      else
        positive(w.comparablePlatform, "Reported platform and operating system agree");
    }
    if (data.ua && headers.get("user-agent") && data.ua !== headers.get("user-agent"))
      negative(w.conflictingPayload, "Browser and request User-Agent values differ");
    if (
      (["platform", "model", "architecture", "bitness"] as const).some(
        (k) =>
          data.hints?.[k] && hints[k] && normal(data.hints[k]) !== normal(hints[k]),
      )
    )
      negative(w.conflictingPayload, "Browser and request Client Hints differ");
    const {
      screenWidth: sw,
      screenHeight: sh,
      viewportWidth: vw,
      viewportHeight: vh,
    } = data;
    if ([sw, sh, vw, vh].some((n) => n !== null && (n === 0 || n > 32768)))
      negative(w.geometry, "Screen or viewport dimensions are implausible");
    else if (sw && sh && vw && vh)
      positive(w.display, "Screen and viewport have plausible dimensions");
    const languages = (headers.get("accept-language") ?? "")
      .split(",")
      .map((s) => s.split(";")[0].trim().toLowerCase().split("-")[0])
      .filter(Boolean);
    if (
      timezoneConflict(data) ||
      (data.language &&
        languages.length &&
        !languages.includes("*") &&
        !languages.includes(data.language.toLowerCase().split("-")[0]))
    )
      negative(w.locale, "Language reports or timezone and UTC offset disagree");
    if (
      data.webgl &&
      /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(data.webgl)
    )
      negative(w.softwareGpu, "WebGL reports software rendering");
    if (data.apis?.includes("canvas") && data.apis.includes("Intl"))
      positive(w.apis, "Expected browser APIs are available");
    if (history.returning)
      positive(w.returning, "Fingerprint matches a retained visit");
    if (history.rapid)
      negative(w.rapid, "Fingerprint repeated within the rapid-visit window");
    if (history.fingerprintHour >= w.fingerprintPerHour)
      negative(w.fingerprintVolume, "High hourly volume for this fingerprint");
    if (history.ipHour >= w.ipPerHour)
      negative(w.ipVolume, "High hourly volume for this IP");
    if (
      !history.rapid &&
      history.fingerprintHour < w.fingerprintPerHour &&
      history.ipHour < w.ipPerHour
    )
      positive(w.frequency, "No recent frequency threshold was crossed");
    if (data.platform && sw && sh && data.cores && data.language && data.timezone)
      positive(w.completeness, "Core device observations are present");
  }
  score = Math.max(0, Math.min(100, score));
  const level: RiskLevel =
    score >= w.low
      ? "Low"
      : score >= w.medium
        ? "Medium"
        : score >= w.high
          ? "High"
          : "Critical";
  const explanation =
    [`${level} risk at ${score}/100`, ...negativeReasons, ...positiveReasons].join(
      ". ",
    ) + ".";
  return { score, level, positiveReasons, negativeReasons, explanation };
}
