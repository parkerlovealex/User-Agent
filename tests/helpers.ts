import { randomUUID } from "node:crypto";
import {
  expect,
  test as base,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from "@playwright/test";
import { resetTestAdminLoginBuckets } from "./support/admin-login-rate-limit";
import {
  publicShortenerTestScope,
  resetTestPublicShortenerBuckets,
} from "./support/public-shortener-rate-limit";

export { expect };

export {
  publicShortenerTestScope,
  resetTestAdminLoginBuckets,
  resetTestPublicShortenerBuckets,
};

export function watchApiFailures(page: Page, scope: string) {
  page.on("response", (response) => {
    const status = response.status();
    const url = response.url();
    if (!url.includes("/api/") || (status !== 403 && status < 500)) return;
    void (async () => {
      let body = "";
      try {
        body = await response.text();
      } catch {
        body = "[response body unavailable]";
      }
      process.stderr.write(
        "[smartlink-test-browser-api-failure] " +
          JSON.stringify({
            scope,
            method: response.request().method(),
            url,
            status,
            body: body.slice(0, 2400),
          }) +
          "\n",
      );
    })();
  });
  page.on("requestfailed", (request) => {
    if (!request.url().includes("/api/")) return;
    process.stderr.write(
      "[smartlink-test-browser-api-request-failed] " +
        JSON.stringify({
          scope,
          method: request.method(),
          url: request.url(),
          failure: request.failure()?.errorText ?? "unknown",
        }) +
        "\n",
    );
  });
}

export async function expectApiStatus(
  response: APIResponse,
  expectedStatus: number,
  context: string,
) {
  if (response.status() === expectedStatus) {
    expect(response.status()).toBe(expectedStatus);
    return;
  }
  let body = "";
  try {
    body = await response.text();
  } catch {
    body = "[response body unavailable]";
  }
  expect(
    response.status(),
    `${context}: expected HTTP ${expectedStatus}, received ${response.status()}; ` +
      `body=${body.slice(0, 3000)}`,
  ).toBe(expectedStatus);
}

// The built-in `request` fixture is isolated from browser storageState. Recreate
// it from the authenticated context state so admin APIs receive the setup cookie.
export const test = base.extend({
  page: async ({ page, baseURL }, provide, testInfo) => {
    const scope = publicShortenerTestScope(testInfo);
    const appOrigin = new URL(baseURL ?? "http://127.0.0.1:3000").origin;
    // Generated drafts also trigger the shortener's rate-limited detection preview.
    await page.context().route(/\/api\/(?:shortener.*|link-detect)$/, async (route) => {
      if (new URL(route.request().url()).origin !== appOrigin) {
        await route.continue();
        return;
      }
      await route.continue({
        headers: {
          ...route.request().headers(),
          "x-smartlink-test-public-shortener-scope": scope,
        },
      });
    });
    await provide(page);
  },
  request: async ({ context, playwright, baseURL }, applyFixture, testInfo) => {
    const scope = publicShortenerTestScope(testInfo);
    const api = await playwright.request.newContext({
      baseURL,
      storageState: await context.storageState(),
      extraHTTPHeaders: {
        "x-smartlink-test-public-shortener-scope": scope,
      },
    });
    try {
      await applyFixture(api);
    } finally {
      await api.dispose();
    }
  },
});
// Keep test traffic isolated by project and test ID. The test-only scope is
// ignored by production and the normal 25-create/15-minute limit remains active.
test.beforeEach(async ({ request }, testInfo) => {
  // Pass the scoped API context for safe reset-failure diagnostics.
  const scope = publicShortenerTestScope(testInfo);
  await resetTestAdminLoginBuckets({ request });
  await resetTestPublicShortenerBuckets({ scope, request });
});
export const origin = "http://127.0.0.1:3000";
export const destination = "https://destination.example/finished?choice=ok";
export const fallback = "https://destination.example/declined";
export const same = { Origin: origin };

// Shared parser for the signed opening token embedded in the notice HTML.
// Keep one canonical pattern so lifecycle and QR workflows validate the same
// token shape instead of maintaining subtly different regular expressions.
export const openingPattern =
  /opening\.[\da-f-]{36}\.[\da-f-]{36}\.\d+\.\d+\.\d+\.(?:-|[A-Za-z0-9_-]{1,2731})\.[\w-]{43}/;
const authenticatedContexts = new WeakSet<APIRequestContext>();
export async function authenticateAdmin(
  api: APIRequestContext,
  requestOrigin = origin,
) {
  if (authenticatedContexts.has(api)) return;
  const currentState = await api.storageState();
  const hasAdminCookie = currentState.cookies.some(
    (cookie) => cookie.name === "ua_admin_session",
  );
  if (!hasAdminCookie) {
    const response = await api.post("/api/admin/login", {
      headers: { Origin: requestOrigin },
      data: {
        email: process.env.SMARTLINK_TEST_ADMIN_EMAIL ?? "owner@example.test",
        password: process.env.SMARTLINK_TEST_ADMIN_PASSWORD,
        website: "",
      },
    });
    expect(response.status(), await response.text()).toBe(200);
  }
  const state = await api.storageState();
  expect(
    state.cookies.some((cookie) => cookie.name === "ua_admin_session"),
  ).toBeTruthy();
  authenticatedContexts.add(api);
}
export async function newLink(api: APIRequestContext) {
  await authenticateAdmin(api);
  const name = "Test " + randomUUID().slice(0, 8);
  const res = await api.post("/api/admin/smartlinks", {
    headers: same,
    data: {
      name,
      destination_url: destination,
      fallback_url: fallback,
      status: "active",
    },
  });
  await expectApiStatus(res, 201, "Create test Smartlink");
  const { id, slug } = await res.json();
  return { id: id as string, slug: slug as string, name };
}
export async function opening(
  api: APIRequestContext,
  slug: string,
  headers: Record<string, string> = {},
) {
  const res = await api.get(`/s/${slug}`, { headers });
  expect(res.status()).toBe(200);
  // A visitor cookie is intentionally not issued on the pre-countdown notice.
  const match = (await res.text()).match(openingPattern);
  expect(match).toBeTruthy();
  return match![0];
}
export async function accept(api: APIRequestContext, token: string) {
  const res = await api.post("/api/consent", {
    headers: same,
    data: { opening: token, decision: "accept" },
  });
  expect(res.status()).toBe(200);
  const state = await api.storageState();
  expect(state.cookies.some((cookie) => cookie.name === "smartlink_visitor")).toBe(
    true,
  );
  return (await res.json()).grant as string;
}
