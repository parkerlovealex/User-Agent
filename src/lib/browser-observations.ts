import { boundedProbe, readBrowserClientHints } from "./browser-client-hints";
import type { AdvancedSignals, Observations } from "./collection-validation";

function read<T>(fn: () => T | undefined): T | null {
  try {
    return fn() ?? null;
  } catch {
    return null;
  }
}

type NetworkInformation = {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
};

type NavigatorWithOptionalSignals = Navigator & {
  deviceMemory?: number;
  webdriver?: boolean;
  brave?: { isBrave?: () => Promise<boolean> };
  userAgentData?: unknown;
  connection?: NetworkInformation;
  mozConnection?: NetworkInformation;
  webkitConnection?: NetworkInformation;
  gpu?: { requestAdapter?: () => Promise<unknown | null> };
  globalPrivacyControl?: boolean;
  doNotTrack?: string | null;
};

function mediaMatch(query: string): boolean | null {
  return read(() => {
    const result = window.matchMedia(query);
    return result.media === "not all" ? null : result.matches;
  });
}

function localStorageAvailable(): boolean | null {
  try {
    const storage = window.localStorage;
    // Access the storage handle only; do not read, write or enumerate stored content.
    return storage !== null && typeof storage === "object";
  } catch {
    return false;
  }
}

function bucketDownlink(value: number | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  if (value < 1) return "lt1" as const;
  if (value < 5) return "1-5" as const;
  if (value < 10) return "5-10" as const;
  return "10plus" as const;
}

function bucketRtt(value: number | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  if (value < 100) return "lt100" as const;
  if (value <= 300) return "100-300" as const;
  return "300plus" as const;
}

function textureBucket(value: number | null) {
  if (value === null || value <= 0) return null;
  if (value < 2048) return "lt2048" as const;
  if (value < 4096) return "2048-4095" as const;
  if (value < 8192) return "4096-8191" as const;
  return "8192plus" as const;
}

function vertexBucket(value: number | null) {
  if (value === null || value <= 0) return null;
  if (value <= 8) return "le8" as const;
  if (value <= 16) return "9-16" as const;
  return "gt16" as const;
}

function readWebgl() {
  try {
    const canvas = document.createElement("canvas");
    const webgl2 = canvas.getContext("webgl2");
    const context =
      webgl2 ?? canvas.getContext("webgl") ?? canvas.getContext("experimental-webgl");
    if (!context || !("getParameter" in context)) {
      return {
        renderer: null,
        summary: {
          available: false,
          version: null,
          maxTextureSizeBucket: null,
          maxVertexAttribsBucket: null,
        } satisfies AdvancedSignals["webgl"],
      };
    }
    const gl = context as WebGLRenderingContext;
    const textureValue = read(() => gl.getParameter(gl.MAX_TEXTURE_SIZE));
    const vertexValue = read(() => gl.getParameter(gl.MAX_VERTEX_ATTRIBS));
    const textureSize =
      typeof textureValue === "number" && Number.isFinite(textureValue)
        ? textureValue
        : null;
    const vertexAttribs =
      typeof vertexValue === "number" && Number.isFinite(vertexValue)
        ? vertexValue
        : null;
    const debug = read(() => gl.getExtension("WEBGL_debug_renderer_info"));
    const rendererValue = debug
      ? read(() =>
          gl.getParameter((debug as WEBGL_debug_renderer_info).UNMASKED_RENDERER_WEBGL),
        )
      : null;
    const renderer =
      typeof rendererValue === "string" && rendererValue.length > 0
        ? rendererValue.slice(0, 240)
        : null;
    return {
      renderer,
      summary: {
        available: true,
        version: webgl2 ? ("webgl2" as const) : ("webgl1" as const),
        maxTextureSizeBucket: textureBucket(textureSize),
        maxVertexAttribsBucket: vertexBucket(vertexAttribs),
      } satisfies AdvancedSignals["webgl"],
    };
  } catch {
    return {
      renderer: null,
      summary: {
        available: null,
        version: null,
        maxTextureSizeBucket: null,
        maxVertexAttribsBucket: null,
      } satisfies AdvancedSignals["webgl"],
    };
  }
}

function displayGamut(): AdvancedSignals["displayGamut"] {
  try {
    if (window.matchMedia("(color-gamut: rec2020)").matches) return "rec2020";
    if (window.matchMedia("(color-gamut: p3)").matches) return "p3";
    const srgb = window.matchMedia("(color-gamut: srgb)");
    return srgb.media === "not all" || !srgb.matches ? null : "srgb";
  } catch {
    return null;
  }
}

function dynamicRange(): AdvancedSignals["dynamicRange"] {
  try {
    const high = window.matchMedia("(dynamic-range: high)");
    return high.media === "not all" ? null : high.matches ? "high" : "standard";
  } catch {
    return null;
  }
}

function doNotTrack(nav: NavigatorWithOptionalSignals): boolean | null {
  const value =
    read(() => nav.doNotTrack) ??
    read(() => (window as Window & { doNotTrack?: string }).doNotTrack);
  if (value === "1" || value === "yes") return true;
  if (value === "0" || value === "no") return false;
  return null;
}

// The collector runs locally during the three-second notice; its payload is not sent until continuation.
export async function readObservations(): Promise<Observations> {
  const nav = navigator as NavigatorWithOptionalSignals;
  const [hints, brave, webgpuAdapter] = await Promise.all([
    readBrowserClientHints().catch(() => null),
    boundedProbe(async () => nav.brave?.isBrave?.()),
    boundedProbe(async () => {
      if (typeof nav.gpu?.requestAdapter !== "function") return null;
      const adapter = await nav.gpu.requestAdapter();
      return adapter !== null;
    }),
  ]);

  const webgl = readWebgl();
  const connection =
    read(() => nav.connection ?? nav.mozConnection ?? nav.webkitConnection) ?? null;
  const visual = read(() => window.visualViewport);
  const gpuApiAvailable =
    read(() => typeof nav.gpu?.requestAdapter === "function") ?? false;
  const webgpuAdapterAvailable =
    gpuApiAvailable && webgpuAdapter !== null ? webgpuAdapter : null;

  const languageValues = read(() => nav.languages?.slice(0, 8)) ?? [];
  const advanced: AdvancedSignals = {
    vendor: read(() => nav.vendor?.slice(0, 120)),
    languages: languageValues.filter(
      (value) =>
        typeof value === "string" &&
        value.length <= 80 &&
        /^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(value),
    ),
    resolvedLocale: read(() =>
      Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 80),
    ),
    cookieEnabled: read(() => nav.cookieEnabled),
    online: read(() => nav.onLine),
    orientationAngle: read(() => screen.orientation?.angle),
    pixelDepth: read(() => screen.pixelDepth),
    visualViewport: {
      width: read(() => (visual ? visual.width : undefined)),
      height: read(() => (visual ? visual.height : undefined)),
      scale: read(() => (visual ? visual.scale : undefined)),
    },
    displayGamut: displayGamut(),
    dynamicRange: dynamicRange(),
    pointer: {
      coarse: mediaMatch("(pointer: coarse)"),
      fine: mediaMatch("(pointer: fine)"),
      hover: mediaMatch("(hover: hover)"),
    },
    storage: {
      localStorage: localStorageAvailable(),
      indexedDB: read(() => typeof indexedDB !== "undefined"),
      storageManager: read(() => typeof nav.storage?.estimate === "function"),
    },
    network: {
      effectiveType: read(() => {
        const value = connection?.effectiveType;
        return ["slow-2g", "2g", "3g", "4g"].includes(value ?? "")
          ? (value as "slow-2g" | "2g" | "3g" | "4g")
          : null;
      }),
      downlinkBucket: bucketDownlink(connection?.downlink),
      rttBucket: bucketRtt(connection?.rtt),
      saveData: read(() => connection?.saveData),
    },
    webgl: webgl.summary,
    webgpu: {
      apiAvailable: gpuApiAvailable,
      adapterAvailable: webgpuAdapterAvailable,
    },
    privacy: {
      globalPrivacyControl: read(() =>
        typeof nav.globalPrivacyControl === "boolean"
          ? nav.globalPrivacyControl
          : undefined,
      ),
      doNotTrack: doNotTrack(nav),
    },
  };

  const capabilities: Record<string, () => boolean> = {
    webgl: () => typeof WebGLRenderingContext !== "undefined",
    webgpu: () => typeof nav.gpu?.requestAdapter === "function",
    Intl: () => typeof Intl.DateTimeFormat === "function",
    touch: () => "ontouchstart" in window,
    connection: () => !!connection,
    storage: () => typeof nav.storage !== "undefined",
  };
  const apis = Object.keys(capabilities).filter((name) => read(capabilities[name]));

  return {
    ua: read(() => nav.userAgent),
    platform: read(() => nav.platform),
    hints: hints ?? null,
    brave: brave ?? null,
    memory: read(() => nav.deviceMemory),
    cores: read(() => nav.hardwareConcurrency),
    touch: read(() => nav.maxTouchPoints),
    screenWidth: read(() => screen.width),
    screenHeight: read(() => screen.height),
    availableWidth: read(() => screen.availWidth),
    availableHeight: read(() => screen.availHeight),
    viewportWidth: read(() => window.innerWidth),
    viewportHeight: read(() => window.innerHeight),
    dpr: read(() => window.devicePixelRatio),
    orientation: read(() => screen.orientation?.type),
    depth: read(() => screen.colorDepth),
    webdriver: read(() => nav.webdriver),
    headless: read(() => /HeadlessChrome|PhantomJS/i.test(nav.userAgent)),
    webgl: webgl.renderer,
    language: read(() => nav.language),
    timezone: read(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
    timezoneOffset: read(() => new Date().getTimezoneOffset()),
    apis,
    advanced,
  };
}
