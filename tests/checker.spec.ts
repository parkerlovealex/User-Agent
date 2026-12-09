import { expect, test } from "@playwright/test";
import type { CollectionResponse } from "../src/lib/collection-types";

const checkerIntro = [
  "Inspect the User-Agent, IP address, browser and device signals",
  "available for this request.",
].join(" ");

const fixture: CollectionResponse = {
  recordingStatus: "confirmed",
  ipAddress: "2001:db8:1234:5678:9abc:def0:1234:5678",
  userAgent: "Mozilla/5.0 test browser",
  language: "en-US",
  timezone: "Asia/Dhaka",
  screenWidth: 1280,
  screenHeight: 800,
  browser: { name: "Chrome", version: "130", confidence: 98, source: "combined" },
  os: { name: "Android", version: "14", confidence: 88, source: "user-agent" },
  device: {
    type: "Mobile",
    vendor: null,
    model: null,
    confidence: 88,
    source: "user-agent",
  },
  inAppBrowser: {
    name: "Instagram",
    version: null,
    confidence: 96,
    source: "user-agent",
  },
  traffic: { classification: "human", confidence: 62, reason: "browser_user_agent" },
  confidence: { browser: 98, os: 88, device: 88, inAppBrowser: 96, traffic: 62 },
  location: {
    country: null,
    countryCode: null,
    region: null,
    city: null,
    latitude: null,
    longitude: null,
  },
  network: {
    isp: null,
    organization: null,
    asn: null,
    domain: null,
    proxy: null,
    vpn: null,
    tor: null,
    hosting: null,
    providerStatus: "unavailable",
  },
  diagnostics: {
    ipVersion: "IPv6",
    ipScope: "non-public",
    reverseDns: [],
    observedAt: "2026-12-09T00:00:00.000Z",
    ipTimezone: "UTC",
    acceptLanguage: "en-US",
    acceptEncoding: "gzip",
    clientHints: null,
  },
};

const enrichmentOffFixture: CollectionResponse = {
  ...fixture,
  os: {
    name: null,
    version: null,
    confidence: 0,
    source: "unavailable",
  },
  inAppBrowser: {
    name: null,
    version: null,
    confidence: 0,
    source: "unavailable",
  },
  location: {
    country: null,
    countryCode: null,
    region: null,
    city: null,
    latitude: null,
    longitude: null,
  },
  network: {
    isp: null,
    organization: null,
    asn: null,
    domain: null,
    proxy: null,
    vpn: null,
    tor: null,
    hosting: null,
    providerStatus: "not_requested",
  },
  diagnostics: {
    ...fixture.diagnostics!,
    reverseDns: [],
    ipTimezone: null,
    acceptLanguage: null,
    acceptEncoding: null,
    clientHints: null,
  },
};

const emptyNetworkAndContextFixture: CollectionResponse = {
  ...enrichmentOffFixture,
  language: null,
  timezone: null,
  screenWidth: null,
  screenHeight: null,
  diagnostics: {
    ...enrichmentOffFixture.diagnostics!,
    reverseDns: null,
    ipTimezone: null,
    acceptLanguage: null,
    acceptEncoding: null,
    clientHints: null,
    observedAt: "",
  },
};

// This test uses the real consent and collection routes with an empty DATABASE_URL.
// No database write is claimed or mocked as successful.
test("no database still shows diagnostics, never claims a saved visit", async ({
  page,
}) => {
  await page.goto("/");
  const collected = page.waitForResponse((response) =>
    response.url().endsWith("/api/collect"),
  );
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  const response = await collected;
  expect(response.status()).toBe(503);
  const data: CollectionResponse = await response.json();
  expect(data.recordingStatus).toBe("unconfirmed");
  expect(data.network.providerStatus).toBe("not_requested");
  expect(data.diagnostics?.reverseDns).toBeNull();
  await expect(page.getByText(/Visit recording is not confirmed/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your User-Agent" })).toBeVisible();
  await expect(page.getByText("Visit recorded after consent.")).toHaveCount(0);
});

test("result layout shows long IPv6, truthful unknowns, and refresh reuses event ID", async ({
  page,
}) => {
  const events: string[] = [];
  await page.route("**/api/collect", async (route) => {
    const payload = route.request().postDataJSON() as { eventId: string };
    events.push(payload.eventId);
    await route.fulfill({ status: 200, json: fixture });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await expect(page.getByText(fixture.ipAddress ?? "")).toBeVisible();
  await expect(page.getByText("IPv4 not tested")).toBeVisible();
  await expect(page.getByText("No PTR records returned")).toBeVisible();
  await expect(page.getByText("Different zones")).toBeVisible();
  const primaryCards = await page
    .locator("[data-checker-primary-card]")
    .evaluateAll((cards) =>
      cards.map((card) => card.getAttribute("data-checker-primary-card")),
    );
  expect(primaryCards).toEqual(["user-agent", "ip"]);
  await expect(
    page.getByRole("region", { name: "Browser and device summary" }).locator("article"),
  ).toHaveCount(3);
  await expect(
    page.getByRole("heading", { name: "Full User-Agent string" }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Copy User-Agent" })).toBeVisible();
  await expect(page.locator('[data-testid="user-agent-summary"] code')).toHaveText(
    fixture.userAgent,
  );
  await expect(page.getByText("Visit recorded after consent.")).toBeVisible();
  for (const width of [320, 360, 768, 1280, 1536, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    expect(overflow, `Overflow at ${width}`).toBe(false);
  }
  await page.getByRole("button", { name: "Refresh results" }).click();
  await expect.poll(() => events.length).toBe(2);
  expect(events[1]).toBe(events[0]);
});

test("copy failure is visible and does not claim success", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("Clipboard denied")) },
    });
  });
  await page.route("**/api/collect", (route) =>
    route.fulfill({ status: 200, json: fixture }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await page.getByRole("button", { name: "Copy IP address" }).click();
  await expect(
    page.getByText("Copy failed. Select and copy the text manually."),
  ).toBeVisible();
});

test("enrichment-off results hide unavailable rows and preserve explicit negative states", async ({
  page,
}) => {
  await page.route("**/api/collect", (route) =>
    route.fulfill({ status: 200, json: enrichmentOffFixture }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Agree & Continue" }).click();

  await expect(page.getByText(checkerIntro)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your User-Agent" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Observed IP address" }),
  ).toBeVisible();
  await expect(page.getByText("Not available", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Network information" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Browser context" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Approximate IP location" }),
  ).toHaveCount(0);
  await expect(page.getByText("No PTR records returned")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Client Hints" })).toHaveCount(0);
  await expect(page.getByText(/Some browsers omit or reduce these values/)).toHaveCount(
    0,
  );
  await expect(
    page.getByText(/IP-derived estimates describe a network location/),
  ).toHaveCount(0);
  await expect(page.getByText("In-app browser")).toBeVisible();
  await expect(page.getByText("Not detected", { exact: true })).toHaveCount(2);

  const summary = page.getByRole("region", { name: "Browser and device summary" });
  await expect(summary.locator("article")).toHaveCount(2);
  const columnCount = await summary.evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns.split(" ").length,
  );
  expect(columnCount).toBe(2);

  const privacy = page.getByRole("region", { name: "Network privacy signals" });
  await expect(privacy.getByText("Not tested", { exact: true })).toHaveCount(2);
  await expect(privacy.getByText("DNS leak")).toBeVisible();
  await expect(privacy.getByText("WebRTC leak")).toBeVisible();
  await expect(privacy.getByText(/unavailable result is not evidence/)).toBeVisible();
});

test("empty detail sections and sub-blocks are hidden with their headings", async ({
  page,
}) => {
  await page.route("**/api/collect", (route) =>
    route.fulfill({ status: 200, json: emptyNetworkAndContextFixture }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Agree & Continue" }).click();

  await expect(page.getByRole("heading", { name: "Network information" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("heading", { name: "Browser context" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Client Hints" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Time information" })).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Network privacy signals" }),
  ).toBeVisible();
});
