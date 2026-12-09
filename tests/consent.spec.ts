import { expect, test } from "@playwright/test";

const cookieName = "ua_consent";
const cookieValue = "accepted.v1";

const mockCollection = {
  ipAddress: "203.0.113.10",
  language: "en-US",
  timezone: "Asia/Dhaka",
  screenWidth: 1280,
  screenHeight: 800,
  userAgent: "Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36",
  browser: {
    name: "Chrome",
    version: "130.0.0.0",
    confidence: 98,
    source: "combined",
  },
  os: {
    name: "Windows",
    version: "10.0",
    confidence: 88,
    source: "user-agent",
  },
  device: {
    type: "Desktop",
    vendor: null,
    model: null,
    confidence: 84,
    source: "user-agent",
  },
  inAppBrowser: {
    name: null,
    version: null,
    confidence: 0,
    source: "unavailable",
  },
  traffic: {
    classification: "human",
    confidence: 62,
    reason: "browser_user_agent",
  },
  confidence: {
    browser: 98,
    os: 88,
    device: 84,
    inAppBrowser: 0,
    traffic: 62,
  },
  location: {
    country: "Example",
    countryCode: "ZZ",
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
};

async function mockCollectionEndpoint(page: import("@playwright/test").Page) {
  await page.route("**/api/collect", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockCollection),
    });
  });
}

test("first visit displays consent without application writes or external calls", async ({
  page,
}) => {
  const applicationWrites: string[] = [];
  const externalRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.origin === "http://127.0.0.1:3000" &&
      request.method() !== "GET" &&
      request.method() !== "HEAD"
    ) {
      applicationWrites.push(`${request.method()} ${url.pathname}`);
    }
    if (url.origin !== "http://127.0.0.1:3000") externalRequests.push(url.origin);
  });

  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Before you use the checker" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Agree & Continue" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Disagree" })).toBeVisible();
  const storage = await page.evaluate(() => ({
    cookies: document.cookie,
    localStorageLength: localStorage.length,
    sessionStorageLength: sessionStorage.length,
  }));
  const initialCookies = await page.context().cookies();
  expect(storage.cookies).not.toContain(`${cookieName}=`);
  expect(storage.localStorageLength).toBe(0);
  expect(storage.sessionStorageLength).toBe(0);
  expect(initialCookies.some((cookie) => cookie.name === cookieName)).toBe(false);
  expect(initialCookies.some((cookie) => cookie.name === "ua_session")).toBe(false);
  expect(initialCookies.some((cookie) => cookie.name === "ua_consent_sig")).toBe(false);
  expect(applicationWrites).toEqual([]);
  expect(externalRequests).toEqual([]);
});

test("Agree saves HttpOnly consent and records the current page only afterward", async ({
  page,
  context,
}) => {
  const collectionRequests: string[] = [];
  await mockCollectionEndpoint(page);
  page.on("request", (request) => {
    if (request.url().endsWith("/api/collect")) {
      collectionRequests.push(request.method());
    }
  });

  await page.goto("/");
  expect(collectionRequests).toEqual([]);
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your connection" })).toBeVisible();
  await expect(page.getByText("203.0.113.10")).toBeVisible();
  expect(collectionRequests).toEqual(["POST"]);

  const cookies = await context.cookies();
  const consent = cookies.find((entry) => entry.name === cookieName);
  const consentSignature = cookies.find((entry) => entry.name === "ua_consent_sig");
  const session = cookies.find((entry) => entry.name === "ua_session");
  expect(consent?.value).toBe(cookieValue);
  expect(consent?.httpOnly).toBe(true);
  expect(consentSignature?.httpOnly).toBe(true);
  expect(consentSignature?.sameSite).toBe("Lax");
  expect(consent?.path).toBe("/");
  expect(consent?.sameSite).toBe("Lax");
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");
  const now = Date.now() / 1000;
  expect(consent?.expires).toBeGreaterThan(now + 2591990);
  expect(consent?.expires).toBeLessThan(now + 2592010);
  expect(await page.evaluate(() => document.cookie.includes("ua_consent="))).toBe(
    false,
  );
});

test("accepted consent survives reload and records a new page view", async ({
  page,
}) => {
  let collectionCount = 0;
  await page.route("**/api/collect", async (route) => {
    collectionCount += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockCollection),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your connection" })).toBeVisible();
  await expect.poll(() => collectionCount).toBe(1);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your connection" })).toBeVisible();
  await expect.poll(() => collectionCount).toBe(2);
  await expect(page.getByRole("button", { name: "Agree & Continue" })).toHaveCount(0);
});

test("Disagree redirects without consent or collection requests", async ({
  page,
  context,
}) => {
  let collectionCount = 0;
  await page.route("**/api/collect", async (route) => {
    collectionCount += 1;
    await route.continue();
  });
  await page.route("https://www.google.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><html><head><title>Redirect verified</title></head><body>Redirect verified</body></html>",
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Disagree" }).click();
  await page.waitForURL("https://www.google.com/");
  await expect(page).toHaveTitle("Redirect verified");
  const cookies = await context.cookies();
  expect(cookies.some((cookie) => cookie.name === cookieName)).toBe(false);
  expect(cookies.some((cookie) => cookie.name === "ua_session")).toBe(false);
  expect(cookies.some((cookie) => cookie.name === "ua_consent_sig")).toBe(false);
  expect(collectionCount).toBe(0);
});

test("privacy policy and terms describe post-consent collection", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "Privacy and Terms" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "1. Privacy Policy" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "2. Terms of Use" })).toBeVisible();
  await expect(page.locator("#terms")).toBeVisible();
  await expect(page.getByText(/ua_session/)).toBeVisible();
  await expect(page.getByText(/90 days/).first()).toBeVisible();
});

test("unknown routes return a real HTTP 404", async ({ page }) => {
  const response = await page.goto("/route-that-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("security headers are present", async ({ page }) => {
  const response = await page.goto("/");
  const headers = response?.headers();
  expect(headers?.["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers?.["content-security-policy"]).not.toContain("unsafe-inline");
  expect(headers?.["content-security-policy"]).not.toContain("unsafe-eval");
  expect(headers?.["content-security-policy"]).toContain("connect-src 'self'");
  expect(headers?.["content-security-policy"]).not.toContain(
    "upgrade-insecure-requests",
  );
  expect(headers?.["x-content-type-options"]).toBe("nosniff");
  expect(headers?.["x-frame-options"]).toBe("DENY");
  expect(headers?.["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers?.["strict-transport-security"]).toContain("max-age=31536000");
});

test("robots and sitemap retain public-page indexing rules", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("/admin");
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain("/privacy");
});

test("page has no horizontal overflow at required widths", async ({ page }) => {
  for (const width of [320, 360, 768, 1280, 1536]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const dimensions = await page.evaluate(() => {
      const navigation = document.querySelector("header nav");
      const privacyLink = navigation?.querySelector('a[href="/privacy"]');
      return {
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        navigationRight: navigation?.getBoundingClientRect().right ?? 0,
        privacyRight: privacyLink?.getBoundingClientRect().right ?? 0,
      };
    });
    expect(
      dimensions.document,
      `Horizontal overflow at ${width}px`,
    ).toBeLessThanOrEqual(dimensions.viewport);
    expect(
      dimensions.navigationRight,
      `Navigation exceeds viewport at ${width}px`,
    ).toBeLessThanOrEqual(dimensions.viewport);
    expect(
      dimensions.privacyRight,
      `Privacy link exceeds viewport at ${width}px`,
    ).toBeLessThanOrEqual(dimensions.viewport);
  }
});

test("post-consent checker remains within the viewport at all required widths", async ({
  page,
}) => {
  await mockCollectionEndpoint(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await expect(page.getByText("203.0.113.10")).toBeVisible();

  for (const width of [320, 360, 768, 1280, 1536]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    expect(
      dimensions.document,
      `Post-consent horizontal overflow at ${width}px`,
    ).toBeLessThanOrEqual(dimensions.viewport);
  }
});
