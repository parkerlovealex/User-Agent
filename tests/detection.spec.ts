import { expect, test } from "@playwright/test";
import { detectClient } from "../src/lib/user-agent-detection";

test("combines Chromium User-Agent and Client Hints for Chrome", () => {
  const userAgent =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36";
  const hints = {
    brands: [{ brand: "Google Chrome", version: "130" }],
    fullVersionList: [{ brand: "Google Chrome", version: "130.0.0.0" }],
    mobile: false,
    platform: "Windows",
    architecture: "x86",
    bitness: "64",
    model: null,
    platformVersion: "10.0.0",
    wow64: false,
  };
  const result = detectClient(userAgent, hints, new Headers());

  expect(result.browser.name).toBe("Chrome");
  expect(result.browser.source).toBe("combined");
  expect(result.browser.confidence).toBe(98);
  expect(result.os.name).toBe("Windows");
  expect(result.device.type).toBe("Desktop");
});

test("recognizes Edge before its embedded Chromium token", () => {
  const userAgent =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0";
  const hints = {
    brands: [{ brand: "Microsoft Edge", version: "130" }],
    fullVersionList: [{ brand: "Microsoft Edge", version: "130.0.0.0" }],
    mobile: false,
    platform: "Windows",
    architecture: null,
    bitness: null,
    model: null,
    platformVersion: null,
    wow64: null,
  };
  const result = detectClient(userAgent, hints, new Headers());

  expect(result.browser.name).toBe("Microsoft Edge");
  expect(result.browser.source).toBe("combined");
});

test("detects common in-app browser identifiers", () => {
  const result = detectClient(
    "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Instagram 350.0.0.0",
    null,
    new Headers(),
  );

  expect(result.inAppBrowser.name).toBe("Instagram");
  expect(result.inAppBrowser.confidence).toBeGreaterThanOrEqual(90);
});

test("classifies link previews and automated crawlers separately", () => {
  const preview = detectClient("TelegramBot (like TwitterBot)", null, new Headers());
  const crawler = detectClient("Googlebot/2.1", null, new Headers());

  expect(preview.traffic.classification).toBe("link_preview");
  expect(crawler.traffic.classification).toBe("bot");
});

test("does not invent browser or device details when signals are absent", () => {
  const result = detectClient("", null, new Headers());

  expect(result.browser.name).toBeNull();
  expect(result.os.name).toBeNull();
  expect(result.device.type).toBeNull();
  expect(result.traffic.classification).toBe("unknown");
});
