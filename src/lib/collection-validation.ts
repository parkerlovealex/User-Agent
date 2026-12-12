import type { ClientHintBrand, ClientHints } from "./collection-types";
import { isObject, onlyKeys } from "./validation";
export const metrics = {
  memory: [0.125, 1024, false],
  cores: [1, 4096, true],
  touch: [0, 1024, true],
  screenWidth: [0, 131072, true],
  screenHeight: [0, 131072, true],
  availableWidth: [0, 131072, true],
  availableHeight: [0, 131072, true],
  viewportWidth: [0, 131072, true],
  viewportHeight: [0, 131072, true],
  dpr: [0.01, 128, false],
  depth: [1, 256, true],
} as const;
type Metric = keyof typeof metrics;
export type Observations = Record<Metric, number | null> & {
  ua: string | null;
  platform: string | null;
  orientation: string | null;
  brave: boolean | null;
  hints: ClientHints | null;
  webdriver?: boolean | null;
  headless?: boolean | null;
  webgl?: string | null;
  language?: string | null;
  timezone?: string | null;
  apis?: string[];
  timezoneOffset?: number | null;
};
const hintStrings = {
  platform: 64,
  platformVersion: 64,
  model: 160,
  architecture: 32,
  bitness: 8,
} as const;
function text(value: unknown, limit: number): string | null {
  if (value == null || value === "") return null;
  if (
    typeof value !== "string" ||
    value.length > limit ||
    /[\p{Cc}\p{Cs}]/u.test(value)
  )
    throw new Error("Invalid text.");
  return value.trim() || null;
}
function bool(value: unknown) {
  if (value == null) return null;
  if (typeof value !== "boolean") throw new Error("Invalid boolean.");
  return value;
}
function brands(value: unknown): ClientHintBrand[] {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 12) throw new Error("Invalid brands.");
  return value.map((item) => {
    if (!isObject(item) || !onlyKeys(item, ["brand", "version"]))
      throw new Error("Invalid brand.");
    const brand = text(item.brand, 64),
      version = text(item.version, 32);
    if (!brand || !version) throw new Error("Invalid brand.");
    return { brand, version };
  });
}
function clientHints(value: unknown): ClientHints | null {
  if (value == null) return null;
  if (
    !isObject(value) ||
    !onlyKeys(value, [
      ...Object.keys(hintStrings),
      "brands",
      "fullVersionList",
      "formFactors",
      "wow64",
      "mobile",
    ])
  )
    throw new Error("Invalid hints.");
  const forms = value.formFactors ?? [];
  if (
    !Array.isArray(forms) ||
    forms.length > 8 ||
    forms.some((f) => typeof f !== "string" || !/^[a-zA-Z -]{1,32}$/.test(f))
  )
    throw new Error("Invalid form factors.");
  return {
    formFactors: forms,
    platform: text(value.platform, 64),
    platformVersion: text(value.platformVersion, 64),
    model: text(value.model, 160),
    architecture: text(value.architecture, 32),
    bitness: text(value.bitness, 8),
    brands: brands(value.brands),
    fullVersionList: brands(value.fullVersionList),
    mobile: bool(value.mobile),
    wow64: bool(value.wow64),
  };
}
export function normalizeObservations(input: unknown): Observations | null {
  if (
    !isObject(input) ||
    !onlyKeys(input, [
      ...Object.keys(metrics),
      "ua",
      "platform",
      "orientation",
      "brave",
      "hints",
      "webdriver",
      "headless",
      "webgl",
      "language",
      "timezone",
      "timezoneOffset",
      "apis",
    ])
  )
    return null;
  try {
    const numbers = {} as Record<Metric, number | null>;
    for (const key of Object.keys(metrics) as Metric[]) {
      const value = input[key];
      const [min, max, integer] = metrics[key];
      if (value == null) {
        numbers[key] = null;
        continue;
      }
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < min ||
        value > max ||
        (integer && !Number.isInteger(value)) ||
        (key === "memory" && !Number.isInteger(Math.log2(value)))
      )
        return null;
      numbers[key] = value;
    }
    const orientation = text(input.orientation, 32);
    if (orientation && !/^(portrait|landscape)-(primary|secondary)$/.test(orientation))
      return null;
    const apis = input.apis ?? [];
    if (
      !Array.isArray(apis) ||
      apis.length > 16 ||
      apis.some(
        (item) =>
          typeof item !== "string" ||
          !["canvas", "webgl", "Intl", "storage", "touch", "connection"].includes(item),
      )
    )
      return null;
    const offset = input.timezoneOffset ?? null;
    if (
      offset !== null &&
      (typeof offset !== "number" ||
        !Number.isInteger(offset) ||
        Math.abs(offset) > 840)
    )
      return null;
    const language = text(input.language, 80);
    if (language && !/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(language))
      return null;
    return {
      ...numbers,
      ua: text(input.ua, 8192),
      platform: text(input.platform, 80),
      orientation,
      brave: bool(input.brave),
      hints: clientHints(input.hints),
      webdriver: bool(input.webdriver),
      headless: bool(input.headless),
      webgl: text(input.webgl, 240),
      language,
      timezone: text(input.timezone, 120),
      timezoneOffset: offset,
      apis: [...new Set(apis as string[])],
    };
  } catch {
    return null;
  }
}
