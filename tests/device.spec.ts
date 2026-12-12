import {
  assessTrust,
  fingerprintFor,
  trustPolicy,
} from "../src/lib/device-intelligence";
import { expect, test } from "@playwright/test";
import { normalizeObservations } from "../src/lib/collection-validation";
import { detectClient } from "../src/lib/user-agent-detection";
import { destinationUrl } from "../src/lib/validation";
import { recordFilter } from "../src/lib/admin-filters";
import { protectCsvValue } from "../src/lib/admin-csv";
function detect(
  ua: string,
  client: Record<string, unknown> = {},
  headers: Record<string, string> = {},
) {
  const data = normalizeObservations(client);
  if (!data) throw new Error("Invalid fixture.");
  return detectClient(new Headers({ "user-agent": ua, ...headers }), data);
}
const android =
  "Mozilla/5.0 (Linux; Android 13; Pixel 7 Pro Build/TQ3A; wv) AppleWebKit/537.36 Chrome/132.0.0.0 Mobile Safari/537.36";
const iphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
for (const [token, app, version] of [
  ["[FBAN/FB4A;FBAV/490.1;]", "Facebook", "490.1"],
  ["[FBAN/Orca-Android;FBAV/5.1;]", "Messenger", "5.1"],
  ["Instagram 310.1", "Instagram", "310.1"],
  ["WhatsApp/2.26", "WhatsApp", "2.26"],
  ["Telegram-Android/12.3", "Telegram", "12.3"],
  ["TikTok/34.5", "TikTok", "34.5"],
  ["Snapchat/12.7", "Snapchat", "12.7"],
  ["TwitterAndroid/10.4", "X", "10.4"],
  ["LinkedInApp/9.2", "LinkedIn", "9.2"],
  ["Pinterest/8.7", "Pinterest", "8.7"],
])
  test(`opening app token · ${app}`, () => {
    const f = detect(android + " " + token).fields;
    expect(f.application_name.value).toBe(app);
    expect(f.application_version.value).toBe(version);
    expect(f.in_app_browser.value).toBe(true);
  });
for (const [token, browser] of [
  ["Edg/131.8", "Microsoft Edge"],
  ["OPR/96.1", "Opera"],
  ["SamsungBrowser/24.0", "Samsung Internet"],
  ["UCBrowser/14.8", "UC Browser"],
  ["Chromium/130.1", "Chromium"],
  ["Firefox/135.5", "Firefox"],
  ["Version/18.4 Mobile/123 Safari/605.1", "Safari"],
])
  test(`recognizes ${browser}`, () => {
    expect(detect("Mozilla/5.0 " + token).fields.browser_name.value).toBe(browser);
  });
test("browser version precision and Client Hints sources", () => {
  const f = detect(
    android,
    { hints: { brands: [{ brand: "Google Chrome", version: "132" }] } },
    {
      "sec-ch-ua-full-version-list": '"Google Chrome";v="132.0.1.7"',
      "sec-ch-ua-arch": '"arm"',
      "sec-ch-ua-bitness": '"64"',
    },
  ).fields;
  expect(f.browser_version.value).toBe("132.0.1.7");
  expect(f.browser_version.source).toBe("sec-ch-ua-full-version-list");
  expect(f.architecture.value).toBe("arm");
  expect(f.bitness.value).toBe("64");
  expect(detect(android, { brave: true }).fields.browser_name.value).toBe("Brave");
  expect(detect(android, { brave: true }).fields.browser_version.value).toBeNull();
});
test("models, families, operating systems and WebViews", () => {
  const g = detect(android).fields;
  expect(g.device_model.value).toBe("Pixel 7 Pro");
  expect(g.manufacturer.value).toBe("Google");
  expect(g.webview.value).toBe("Android WebView");
  expect(g.application_name.value).toBeNull();
  expect(detect(iphone).fields.device_model.value).toBeNull();
  expect(detect(iphone).fields.webview.value).toBe("iOS WebView");
  expect(detect(iphone).fields.device_family.value).toBe("iPhone");
  expect(
    detect(android.replace("Pixel 7 Pro", "SM-S918B")).fields.manufacturer.value,
  ).toBe("Samsung");
  expect(
    detect(
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile",
    ).fields.device_model.value,
  ).toBeNull();
  expect(detect("WhatsApp/2.24.1").fields.application_name.value).toBeNull();
  expect(
    detect("Mozilla/5.0 (iPad; CPU OS 18_4 like Mac OS X)").fields.operating_system
      .value,
  ).toBe("iPadOS");
  expect(
    detect("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0.0.0").fields
      .manufacturer.value,
  ).toBeNull();
});
test("unknown signals, zero touch, distinct screen and viewport, approximate memory", () => {
  const f = detect("", {
    memory: 8,
    touch: 0,
    screenWidth: 1920,
    viewportWidth: 914,
  }).fields;
  expect(f.device_memory_estimate.availability).toBe("Partially Available");
  expect(f.touchscreen.value).toBe(false);
  expect(f.screen_width.value).toBe(1920);
  expect(f.viewport_width.value).toBe(914);
  for (const key of [
    "browser_name",
    "device_model",
    "logical_cpu_cores",
    "application_name",
  ] as const)
    expect(f[key]).toEqual({
      value: null,
      source: "Unavailable",
      confidence: null,
      availability: "Not Available",
    });
});
test("validation restricts payload shape, destinations, filters and CSV cells", () => {
  for (const p of [
    { ip: "127.0.0.1" },
    { memory: 7 },
    { touch: -1 },
    { hints: { unrelated: "x" } },
    { screenWidth: "100" },
    { hints: { brands: [{ brand: "x", version: 2 }] } },
  ])
    expect(normalizeObservations(p)).toBeNull();
  for (const u of [
    "javascript:alert(1)",
    "//example.com",
    "https:///example.com",
    "https://name:pw@example.com",
    "https:\\\\example.org",
    "file:///tmp/a",
    "data:text/plain,hi",
  ])
    expect(destinationUrl(u)).toBeNull();
  expect(destinationUrl("https://example.com/path?q=1#next")).toBe(
    "https://example.com/path?q=1#next",
  );
  for (const p of [
    "from=2025-02-30",
    "screen=no",
    "ram=NaN",
    "smartlink=no",
    "from=2026-02-01&to=2026-01-31",
  ])
    expect(() => recordFilter(new URLSearchParams(p))).toThrow();
  expect(protectCsvValue(" =1+2")).toBe('"\' =1+2"');
});

test("form factors, hardware signals and ambiguous in-app markers", () => {
  const f = detect(
    "Mozilla/5.0 (X11; Linux x86_64)",
    {},
    { "sec-ch-ua-form-factors": '"Desktop"', "device-memory": "8" },
  ).fields;
  expect(f.device_type.source).toBe("sec-ch-ua-form-factors");
  expect(f.device_type.value).toBe("Desktop");
  expect(f.architecture.value).toBe("x86");
  expect(f.bitness.value).toBe("64");
  expect(f.device_memory_estimate.source).toBe("device-memory");
  expect(
    detect("Mozilla/5.0 (Linux; Android 12; K)").fields.device_type.value,
  ).toBeNull();
  expect(detect(android + " [FBAV/1.2]").fields.application_name.value).toBeNull();
  expect(detect(android + " musical_ly_35.4").fields.application_version.value).toBe(
    "35.4",
  );
  expect(
    detect(android + " [FBMF/Acme;FBBD/Acme Mobile;]").fields.device_brand.value,
  ).toBe("Acme Mobile");
});

const signals = {
  ua: android,
  platform: "Linux armv8l",
  cores: 8,
  memory: 4,
  touch: 5,
  webgl: "Example GPU",
  language: "en-GB",
  timezone: "UTC",
  timezoneOffset: 0,
  screenWidth: 900,
  screenHeight: 1500,
  viewportWidth: 820,
  viewportHeight: 1110,
  apis: ["canvas", "Intl"],
  hints: {
    platform: "Android",
    architecture: "ARM",
    bitness: "64",
    model: "Pixel 7 Pro",
    brands: [{ brand: "Chromium", version: "132" }],
  },
};
const clientHeaders = new Headers({
  "user-agent": android,
  "accept-language": "en-GB,en;q=0.9",
});
const first = { rapid: false, returning: false, ipHour: 0, fingerprintHour: 0 };
test("v1 links only normalized hardware groups and ignores volatile observations", () => {
  const key = "unit-test-key";
  const fingerprint = (data: object, headers = clientHeaders) =>
    fingerprintFor(normalizeObservations(data)!, headers, key);
  const f = fingerprint(signals);
  expect(f.version).toBe("v1");
  expect(f.hash).toMatch(/^[0-9a-f]{64}$/);
  expect(
    fingerprint(
      {
        ...signals,
        ua: iphone,
        timezone: "Europe/London",
        language: "ja",
        webdriver: true,
        screenWidth: 1200,
        viewportHeight: 600,
        orientation: "landscape-primary",
        webgl: "  EXAMPLE  gpu ",
        hints: { ...signals.hints, model: " PIXEL  7 pro " },
      },
      new Headers({ "x-vercel-forwarded-for": "192.0.2.5", "user-agent": "changed" }),
    ),
  ).toEqual(f);
  expect(fingerprint({ ...signals, cores: 4 }).hash).not.toBe(f.hash);
  expect(
    fingerprintFor(normalizeObservations(signals)!, clientHeaders, key + "2").hash,
  ).not.toBe(f.hash);
  for (const data of [
    {},
    { ua: android },
    { screenWidth: 900, screenHeight: 1500, ua: android },
    { platform: "Linux", cores: 8, memory: 4 },
  ])
    expect(fingerprint(data).hash).toBeNull();
});
test("trust reasons cover consistency, browser automation, traffic and rejected evidence", () => {
  const baseline = assessTrust(normalizeObservations(signals)!, clientHeaders, first);
  expect(baseline.level).toBe("Low");
  expect(baseline.negativeReasons).toEqual([]);
  expect(baseline.positiveReasons).toHaveLength(6);
  for (const [change, reason] of [
    [{ webdriver: true }, "Automation"],
    [{ headless: true }, "Automation"],
    [{ platform: "Win32" }, "platform"],
    [{ hints: { brands: [{ brand: "Firefox", version: "132" }] } }, "Client Hints"],
    [{ webgl: "SwiftShader" }, "WebGL"],
    [{ language: "de" }, "Language"],
    [{ timezoneOffset: -60 }, "timezone"],
    [{ screenWidth: 0 }, "dimensions"],
    [{ ua: "different" }, "User-Agent"],
  ] as const) {
    const result = assessTrust(
      normalizeObservations({ ...signals, ...change })!,
      clientHeaders,
      first,
    );
    expect(result.score).toBeLessThan(baseline.score);
    expect(result.negativeReasons.join(" ")).toContain(reason);
  }
  for (const token of [{ tokenValid: false }, { payloadTampered: true }]) {
    const result = assessTrust(normalizeObservations({})!, new Headers(), {
      ...first,
      ...token,
    });
    expect(result.level).toBe("Critical");
    expect(result.negativeReasons).toHaveLength(1);
  }
  const busy = {
    returning: true,
    rapid: true,
    ipHour: trustPolicy.ipPerHour,
    fingerprintHour: trustPolicy.fingerprintPerHour,
  };
  const repeated = assessTrust(normalizeObservations(signals)!, clientHeaders, busy);
  expect(repeated.negativeReasons).toHaveLength(3);
  expect(repeated.positiveReasons.join(" ")).toContain("Fingerprint");
  expect(repeated.explanation).toContain("hourly");
  for (let mask = 0; mask < 64; mask++) {
    const result = assessTrust(
      normalizeObservations({
        ...signals,
        webdriver: !!(mask & 1),
        platform: mask & 2 ? "Windows" : "Android",
        webgl: mask & 4 ? "llvmpipe" : "GPU",
        language: mask & 8 ? "it" : "en",
        viewportWidth: mask & 16 ? 0 : 1000,
        ua: mask & 32 ? "other" : android,
      })!,
      clientHeaders,
      busy,
    );
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.level).toBe(
      result.score >= 75
        ? "Low"
        : result.score >= 50
          ? "Medium"
          : result.score >= 25
            ? "High"
            : "Critical",
    );
  }
});
test("optional telemetry is bounded and typed", () => {
  expect(normalizeObservations({})).toBeTruthy();
  for (const data of [
    { apis: "canvas" },
    { apis: ["unexpected"] },
    { timezoneOffset: 841 },
    { language: "en US" },
    { timezone: "x".repeat(121) },
    { webgl: "x".repeat(241) },
    { webdriver: 1 },
    { headless: [] },
    { hints: { bitness: 64 } },
    { cores: 1.5 },
    { ua: "\u0000" },
  ])
    expect(normalizeObservations(data)).toBeNull();
});

test("minor graphics revisions stay stable and inconsistent hints lower trust", () => {
  const a = normalizeObservations({ ...signals, webgl: "Demo GPU Driver 4.32.5" })!;
  const b = normalizeObservations({ ...signals, webgl: "Demo GPU Driver 4.33.6" })!;
  expect(fingerprintFor(a, clientHeaders, "test").hash).toBe(
    fingerprintFor(b, clientHeaders, "test").hash,
  );
  const conflict = new Headers(clientHeaders);
  conflict.set("sec-ch-ua-arch", '"x86"');
  expect(assessTrust(a, conflict, first).negativeReasons).toContain(
    "Browser and request Client Hints differ",
  );
});
