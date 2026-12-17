import { randomUUID } from "node:crypto";
import {
  expect,
  test as base,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from "@playwright/test";
import { resetTestAdminLoginBuckets } from "./support/admin-login-rate-limit";
import { resetTestPublicShortenerBuckets } from "./support/public-shortener-rate-limit";

export { expect };

export { resetTestAdminLoginBuckets, resetTestPublicShortenerBuckets };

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
  request: async ({ context, playwright, baseURL }, applyFixture) => {
    const api = await playwright.request.newContext({
      baseURL,
      storageState: await context.storageState(),
    });
    try {
      await applyFixture(api);
    } finally {
      await api.dispose();
    }
  },
});
// Keep the intentional five-attempt throttling test isolated from other tests.
// The test-run namespace and per-test reset do not alter production buckets.
test.beforeEach(async () => {
  await resetTestAdminLoginBuckets();
  await resetTestPublicShortenerBuckets();
});
export const origin = "http://127.0.0.1:3000";
export const destination = "https://destination.example/finished?choice=ok";
export const fallback = "https://destination.example/declined";
export const same = { Origin: origin };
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
  const match = (await res.text()).match(
    /opening\.[\da-f-]{36}\.[\da-f-]{36}\.\d+\.\d+\.\d+\.(?:-|[A-Za-z0-9_-]{1,2731})\.[\w-]{43}/,
  );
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
  expect(state.cookies.some((cookie) => cookie.name === "smartlink_visitor")).toBe(true);
  return (await res.json()).grant as string;
}
