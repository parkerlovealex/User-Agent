import { expect, test } from "@playwright/test";

test("collection endpoint rejects requests before consent without touching the database", async ({
  request,
}) => {
  const response = await request.post("/api/collect", {
    headers: {
      Origin: "http://127.0.0.1:3000",
      "Content-Type": "application/json",
    },
    data: {},
  });
  expect(response.status()).toBe(403);
  expect(await response.json()).toEqual({
    error: "Consent is required before collection.",
  });
  expect(response.headers()["set-cookie"]).toBeUndefined();
});

test("consent endpoint accepts the browser origin matching the Host header", async ({
  request,
}) => {
  const response = await request.post("/api/consent", {
    headers: {
      Origin: "http://127.0.0.1:3000",
      "Sec-Fetch-Site": "same-origin",
      "Content-Type": "application/json",
    },
    data: { action: "agree", version: "accepted.v1" },
  });
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ accepted: true });
  expect(response.headers()["set-cookie"]).toContain("ua_consent=accepted.v1");
  expect(response.headers()["set-cookie"]).toContain("HttpOnly");
});

test("consent endpoint rejects a cross-origin write", async ({ request }) => {
  const response = await request.post("/api/consent", {
    headers: {
      Origin: "https://attacker.example",
      "Sec-Fetch-Site": "cross-site",
      "Content-Type": "application/json",
    },
    data: { action: "agree", version: "accepted.v1" },
  });
  expect(response.status()).toBe(403);
  expect(response.headers()["set-cookie"]).toBeUndefined();
});

test("consent endpoint rejects a different port on the same hostname", async ({
  request,
}) => {
  const response = await request.post("/api/consent", {
    headers: {
      Origin: "http://127.0.0.1:3001",
      "Sec-Fetch-Site": "cross-site",
      "Content-Type": "application/json",
    },
    data: { action: "agree", version: "accepted.v1" },
  });
  expect(response.status()).toBe(403);
  expect(response.headers()["set-cookie"]).toBeUndefined();
});

test("collection endpoint rejects invalid payloads after valid consent", async ({
  page,
}) => {
  await page.route("**/api/collect", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ipAddress: null,
        userAgent: "",
        language: null,
        timezone: null,
        screenWidth: null,
        screenHeight: null,
        browser: { name: null, version: null, confidence: 0, source: "unavailable" },
        os: { name: null, version: null, confidence: 0, source: "unavailable" },
        device: {
          type: null,
          vendor: null,
          model: null,
          confidence: 0,
          source: "unavailable",
        },
        inAppBrowser: {
          name: null,
          version: null,
          confidence: 0,
          source: "unavailable",
        },
        traffic: {
          classification: "unknown",
          confidence: 0,
          reason: "missing_user_agent",
        },
        confidence: { browser: 0, os: 0, device: 0, inAppBrowser: 0, traffic: 0 },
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
      }),
    }),
  );

  await page.goto("/");
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your connection" })).toBeVisible();

  const response = await page.request.post("/api/collect", {
    headers: { Origin: "http://127.0.0.1:3000" },
    data: {},
  });
  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({
    error: "Invalid collection payload.",
  });
});

test("collection endpoint rejects a forged consent cookie", async ({ request }) => {
  const response = await request.post("/api/collect", {
    headers: {
      Origin: "http://127.0.0.1:3000",
      Cookie: "ua_consent=accepted.v1; ua_consent_sig=forged",
      "Content-Type": "application/json",
    },
    data: {},
  });
  expect(response.status()).toBe(403);
  expect(await response.json()).toEqual({
    error: "Consent is required before collection.",
  });
});
