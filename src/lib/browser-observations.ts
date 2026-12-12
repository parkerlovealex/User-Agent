import { boundedProbe, readBrowserClientHints } from "./browser-client-hints";
import type { Observations } from "./collection-validation";
function read<T>(fn: () => T | undefined): T | null {
  try {
    return fn() ?? null;
  } catch {
    return null;
  }
}
// Called only by the user's accept handler after the server returns a valid grant.
export async function readObservations(): Promise<Observations> {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    webdriver?: boolean;
    brave?: { isBrave?: () => Promise<boolean> };
  };
  const [hints, brave] = await Promise.all([
    readBrowserClientHints().catch(() => null),
    boundedProbe(async () => nav.brave?.isBrave?.()),
  ]);
  const webgl = await boundedProbe(async () => {
    const canvas = document.createElement("canvas");
    const context =
      canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!context || !("getExtension" in context)) return null;
    const debug = (context as WebGLRenderingContext).getExtension(
      "WEBGL_debug_renderer_info",
    );
    if (!debug) return null;
    return String(
      (context as WebGLRenderingContext).getParameter(debug.UNMASKED_RENDERER_WEBGL),
    );
  });
  const capabilities: Record<string, () => boolean> = {
    canvas: () => typeof HTMLCanvasElement !== "undefined",
    webgl: () => typeof WebGLRenderingContext !== "undefined",
    Intl: () => typeof Intl.DateTimeFormat === "function",
    touch: () => "ontouchstart" in window,
    connection: () => "connection" in nav,
  };
  const apis = Object.keys(capabilities).filter((name) => read(capabilities[name]));
  return {
    ua: read(() => nav.userAgent),
    platform: read(() => nav.platform),
    hints,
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
    webgl: webgl ?? null,
    language: read(() => nav.language),
    timezone: read(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
    timezoneOffset: read(() => new Date().getTimezoneOffset()),
    apis,
  };
}
