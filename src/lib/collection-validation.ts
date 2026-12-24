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
type NullableBoolean = boolean | null;
type NullableText = string | null;

export type AdvancedSignals = {
  vendor: NullableText;
  languages: string[];
  resolvedLocale: NullableText;
  cookieEnabled: NullableBoolean;
  online: NullableBoolean;
  orientationAngle: number | null;
  pixelDepth: number | null;
  visualViewport: {
    width: number | null;
    height: number | null;
    scale: number | null;
  };
  displayGamut: "srgb" | "p3" | "rec2020" | null;
  dynamicRange: "standard" | "high" | null;
  pointer: {
    coarse: NullableBoolean;
    fine: NullableBoolean;
    hover: NullableBoolean;
  };
  storage: {
    localStorage: NullableBoolean;
    indexedDB: NullableBoolean;
    storageManager: NullableBoolean;
  };
  network: {
    effectiveType: "slow-2g" | "2g" | "3g" | "4g" | null;
    downlinkBucket: "lt1" | "1-5" | "5-10" | "10plus" | null;
    rttBucket: "lt100" | "100-300" | "300plus" | null;
    saveData: NullableBoolean;
  };
  webgl: {
    available: NullableBoolean;
    version: "webgl1" | "webgl2" | null;
    maxTextureSizeBucket: "lt2048" | "2048-4095" | "4096-8191" | "8192plus" | null;
    maxVertexAttribsBucket: "le8" | "9-16" | "gt16" | null;
  };
  webgpu: {
    apiAvailable: NullableBoolean;
    adapterAvailable: NullableBoolean;
  };
  privacy: {
    globalPrivacyControl: NullableBoolean;
    doNotTrack: NullableBoolean;
  };
  pdfViewerEnabled: NullableBoolean;
  plugins: { count: number | null; names: string[] };
  cpuBucket: number | null;
  webrtc: {
    candidates: {
      type: string;
      protocol: string;
      address: string;
      port: number | null;
    }[];
  };
  dns: {
    servers: { ip: string; country: string | null; isp: string | null }[];
  };
};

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
  advanced: AdvancedSignals;
};

const emptyAdvanced = (): AdvancedSignals => ({
  vendor: null,
  languages: [],
  resolvedLocale: null,
  cookieEnabled: null,
  online: null,
  orientationAngle: null,
  pixelDepth: null,
  visualViewport: { width: null, height: null, scale: null },
  displayGamut: null,
  dynamicRange: null,
  pointer: { coarse: null, fine: null, hover: null },
  storage: { localStorage: null, indexedDB: null, storageManager: null },
  network: {
    effectiveType: null,
    downlinkBucket: null,
    rttBucket: null,
    saveData: null,
  },
  webgl: {
    available: null,
    version: null,
    maxTextureSizeBucket: null,
    maxVertexAttribsBucket: null,
  },
  webgpu: { apiAvailable: null, adapterAvailable: null },
  privacy: { globalPrivacyControl: null, doNotTrack: null },
  pdfViewerEnabled: null,
  plugins: { count: null, names: [] },
  cpuBucket: null,
  webrtc: { candidates: [] },
  dns: { servers: [] },
});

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

function bool(value: unknown): NullableBoolean {
  if (value == null) return null;
  if (typeof value !== "boolean") throw new Error("Invalid boolean.");
  return value;
}

function numberValue(
  value: unknown,
  minimum: number,
  maximum: number,
  integer = false,
): number | null {
  if (value == null) return null;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < minimum ||
    value > maximum ||
    (integer && !Number.isInteger(value))
  )
    throw new Error("Invalid number.");
  return value;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  if (value == null) return null;
  if (typeof value !== "string" || !allowed.includes(value as T))
    throw new Error("Invalid option.");
  return value as T;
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

function languageList(value: unknown): string[] {
  if (value == null) return [];
  if (
    !Array.isArray(value) ||
    value.length > 8 ||
    value.some(
      (item) =>
        typeof item !== "string" ||
        item.length > 80 ||
        !/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(item),
    )
  )
    throw new Error("Invalid language list.");
  return [...new Set(value as string[])];
}

function nestedObject(value: unknown): Record<string, unknown> {
  if (value == null) return {};
  if (!isObject(value)) throw new Error("Invalid nested advanced signal.");
  return value;
}

function advancedSignals(value: unknown): AdvancedSignals {
  if (value == null) return emptyAdvanced();
  if (
    !isObject(value) ||
    !onlyKeys(value, [
      "vendor",
      "languages",
      "resolvedLocale",
      "cookieEnabled",
      "online",
      "orientationAngle",
      "pixelDepth",
      "visualViewport",
      "displayGamut",
      "dynamicRange",
      "pointer",
      "storage",
      "network",
      "webgl",
      "webgpu",
      "privacy",
      "pdfViewerEnabled",
      "plugins",
      "cpuBucket",
      "webrtc",
      "dns",
    ])
  )
    throw new Error("Invalid advanced signals.");

  const visual = nestedObject(value.visualViewport);
  const pointer = nestedObject(value.pointer);
  const storage = nestedObject(value.storage);
  const network = nestedObject(value.network);
  const webgl = nestedObject(value.webgl);
  const webgpu = nestedObject(value.webgpu);
  const privacy = nestedObject(value.privacy);
  const plugins = nestedObject(value.plugins);
  const webrtc = nestedObject(value.webrtc);
  const dns = nestedObject(value.dns);

  for (const [nested, keys] of [
    [visual, ["width", "height", "scale"]],
    [pointer, ["coarse", "fine", "hover"]],
    [storage, ["localStorage", "indexedDB", "storageManager"]],
    [network, ["effectiveType", "downlinkBucket", "rttBucket", "saveData"]],
    [webgl, ["available", "version", "maxTextureSizeBucket", "maxVertexAttribsBucket"]],
    [webgpu, ["apiAvailable", "adapterAvailable"]],
    [privacy, ["globalPrivacyControl", "doNotTrack"]],
    [plugins, ["count", "names"]],
    [webrtc, ["candidates"]],
    [dns, ["servers"]],
  ] as const) {
    if (!isObject(nested) || !onlyKeys(nested, keys))
      throw new Error("Invalid nested advanced signal.");
  }

  const orientationAngle = numberValue(value.orientationAngle, 0, 359, true);
  const normalizedWebglAvailable = bool(webgl.available);
  const normalizedWebglVersion = oneOf(webgl.version, ["webgl1", "webgl2"] as const);
  const maxTextureSizeBucket = oneOf(webgl.maxTextureSizeBucket, [
    "lt2048",
    "2048-4095",
    "4096-8191",
    "8192plus",
  ] as const);
  const maxVertexAttribsBucket = oneOf(webgl.maxVertexAttribsBucket, [
    "le8",
    "9-16",
    "gt16",
  ] as const);
  const apiAvailable = bool(webgpu.apiAvailable);
  const adapterAvailable = bool(webgpu.adapterAvailable);
  if (adapterAvailable === true && apiAvailable === false)
    throw new Error("WebGPU adapter cannot exist without the API.");

  return {
    vendor: text(value.vendor, 120),
    languages: languageList(value.languages),
    resolvedLocale: text(value.resolvedLocale, 80),
    cookieEnabled: bool(value.cookieEnabled),
    online: bool(value.online),
    orientationAngle,
    pixelDepth: numberValue(value.pixelDepth, 1, 256, true),
    visualViewport: {
      width: numberValue(visual.width, 0, 131072),
      height: numberValue(visual.height, 0, 131072),
      scale: numberValue(visual.scale, 0.01, 128),
    },
    displayGamut: oneOf(value.displayGamut, ["srgb", "p3", "rec2020"] as const),
    dynamicRange: oneOf(value.dynamicRange, ["standard", "high"] as const),
    pointer: {
      coarse: bool(pointer.coarse),
      fine: bool(pointer.fine),
      hover: bool(pointer.hover),
    },
    storage: {
      localStorage: bool(storage.localStorage),
      indexedDB: bool(storage.indexedDB),
      storageManager: bool(storage.storageManager),
    },
    network: {
      effectiveType: oneOf(network.effectiveType, [
        "slow-2g",
        "2g",
        "3g",
        "4g",
      ] as const),
      downlinkBucket: oneOf(network.downlinkBucket, [
        "lt1",
        "1-5",
        "5-10",
        "10plus",
      ] as const),
      rttBucket: oneOf(network.rttBucket, ["lt100", "100-300", "300plus"] as const),
      saveData: bool(network.saveData),
    },
    webgl: {
      available: normalizedWebglAvailable,
      version: normalizedWebglVersion,
      maxTextureSizeBucket,
      maxVertexAttribsBucket,
    },
    webgpu: { apiAvailable, adapterAvailable },
    privacy: {
      globalPrivacyControl: bool(privacy.globalPrivacyControl),
      doNotTrack: bool(privacy.doNotTrack),
    },
    pdfViewerEnabled: bool(value.pdfViewerEnabled),
    plugins: pluginList(plugins),
    cpuBucket: numberValue(value.cpuBucket, 1, 5, true),
    webrtc: { candidates: webrtcCandidates(webrtc.candidates) },
    dns: { servers: dnsServers(dns.servers) },
  };
}

function webrtcCandidates(value: unknown) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 16)
    throw new Error("Invalid WebRTC candidates.");
  return value.map((item) => {
    if (!isObject(item) || !onlyKeys(item, ["type", "protocol", "address", "port"]))
      throw new Error("Invalid WebRTC candidate.");
    const type = oneOf(item.type, ["host", "srflx", "prflx", "relay"] as const);
    const protocol = oneOf(item.protocol, ["udp", "tcp"] as const);
    const address = text(item.address, 100);
    if (!type || !protocol || !address) throw new Error("Invalid WebRTC candidate.");
    return {
      type,
      protocol,
      address,
      port: numberValue(item.port, 0, 65535, true),
    };
  });
}

function dnsServers(value: unknown) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 16)
    throw new Error("Invalid DNS servers.");
  return value.map((item) => {
    if (!isObject(item) || !onlyKeys(item, ["ip", "country", "isp"]))
      throw new Error("Invalid DNS server.");
    const ip = text(item.ip, 60);
    if (!ip) throw new Error("Invalid DNS server.");
    return { ip, country: text(item.country, 80), isp: text(item.isp, 160) };
  });
}

function pluginList(value: Record<string, unknown>): {
  count: number | null;
  names: string[];
} {
  const names = value.names ?? [];
  if (
    !Array.isArray(names) ||
    names.length > 20 ||
    names.some(
      (item) =>
        typeof item !== "string" || item.length > 100 || /[\p{Cc}\p{Cs}]/u.test(item),
    )
  )
    throw new Error("Invalid plugins.");
  return {
    count: numberValue(value.count, 0, 1000, true),
    names: [...new Set(names as string[])],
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
      "advanced",
    ])
  )
    return null;

  try {
    const numbers = {} as Record<Metric, number | null>;
    for (const key of Object.keys(metrics) as Metric[]) {
      const value = input[key];
      const [min, max, integer] = metrics[key];
      const normalized = numberValue(value, min, max, integer);
      if (
        key === "memory" &&
        normalized !== null &&
        !Number.isInteger(Math.log2(normalized))
      )
        return null;
      numbers[key] = normalized;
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
          !["webgl", "webgpu", "Intl", "touch", "connection", "storage"].includes(item),
      )
    )
      return null;

    const offset = numberValue(input.timezoneOffset, -840, 840, true);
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
      advanced: advancedSignals(input.advanced),
    };
  } catch {
    return null;
  }
}
