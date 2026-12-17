import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import type {
  BrowserContext,
  Frame,
  Page,
  Request,
} from "@playwright/test";
import {
  accept,
  authenticateAdmin,
  destination,
  expect,
  fallback,
  newLink,
  opening,
  publicShortenerTestScope,
  same,
  test,
  watchApiFailures,
} from "./helpers";
import { isValidAutomaticSlug } from "../src/lib/shortener-shared";

function createUniqueCustomAlias() {
  return `A${randomUUID().replaceAll("-", "").slice(0, 6)}`;
}

const destinationRouteContexts = new WeakSet<BrowserContext>();
const knownDestinationNetworkFailure =
  /ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_FAILED|ERR_CONNECTION_RESET|SEC_ERROR_UNKNOWN_ISSUER|ERR_CERT_AUTHORITY_INVALID/;

async function installDestinationRoute(context: BrowserContext) {
  if (destinationRouteContexts.has(context)) return;
  await context.route(/^https:\/\/destination\.example(?:\/|$)/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><html><head><title>Destination fixture</title></head><body>Destination reached</body></html>",
    }),
  );
  destinationRouteContexts.add(context);
}

async function prepareExternalNavigation(page: Page, target: string) {
  await installDestinationRoute(page.context());
  const matchesTarget = (request: Request) =>
    request.isNavigationRequest() && request.url() === target;
  const isBrowserErrorDocument = (url: string) =>
    url.startsWith("chrome-error://") ||
    url.startsWith("about:neterror") ||
    url.startsWith("webkit-error://");
  const isTerminalUrl = (url: string) =>
    url === target || isBrowserErrorDocument(url);

  const settled = new Promise<void>((resolve, reject) => {
    let observedTarget: string | null = null;
    let terminalUrl: string | null = null;
    let domContentLoaded = false;
    let loadCompleted = false;
    let requestFailure: string | null = null;
    let requestTerminal = false;
    let graceTimer: ReturnType<typeof setTimeout> | undefined;
    const timerRef: { current: ReturnType<typeof setTimeout> | null } = {
      current: null,
    };

    const cleanup = () => {
      page.off("request", onRequest);
      page.off("requestfinished", onRequestFinished);
      page.off("requestfailed", onRequestFailed);
      page.off("framenavigated", onFrameNavigated);
      page.off("domcontentloaded", onDomContentLoaded);
      page.off("load", onLoad);
      if (timerRef.current) clearTimeout(timerRef.current);
      if (graceTimer) clearTimeout(graceTimer);
    };

    const fail = (error: Error) => {
      cleanup();
      reject(error);
    };

    const maybeSettle = () => {
      const lifecycleSettled =
        loadCompleted || (requestFailure !== null && domContentLoaded);
      if (
        observedTarget !== target ||
        !requestTerminal ||
        !terminalUrl ||
        !lifecycleSettled ||
        graceTimer
      )
        return;

      graceTimer = setTimeout(() => {
        graceTimer = undefined;
        const currentUrl = page.url();
        if (
          !isTerminalUrl(currentUrl) ||
          currentUrl !== terminalUrl ||
          (!loadCompleted && !(requestFailure !== null && domContentLoaded))
        )
          return;

        const knownNetworkFailure =
          requestFailure !== null &&
          knownDestinationNetworkFailure.test(requestFailure);
        if (
          requestFailure &&
          !knownNetworkFailure &&
          !isBrowserErrorDocument(currentUrl)
        ) {
          fail(
            new Error(
              `Unexpected destination navigation failure: ${requestFailure}`,
            ),
          );
          return;
        }

        cleanup();
        resolve();
      }, 200);
    };

    const onRequest = (request: Request) => {
      if (matchesTarget(request)) observedTarget = request.url();
    };

    const onRequestFinished = (request: Request) => {
      if (!matchesTarget(request)) return;
      if (observedTarget !== target) {
        fail(new Error(`Destination request was not observed: ${target}`));
        return;
      }
      requestTerminal = true;
      if (page.url() === target && !terminalUrl) terminalUrl = target;
      maybeSettle();
    };

    const onRequestFailed = (request: Request) => {
      if (!matchesTarget(request)) return;
      if (observedTarget !== target) {
        fail(new Error(`Destination request was not observed: ${target}`));
        return;
      }
      requestFailure =
        request.failure()?.errorText ?? "unknown navigation failure";
      requestTerminal = true;
      const currentUrl = page.url();
      if (isTerminalUrl(currentUrl) && !terminalUrl) terminalUrl = currentUrl;
      maybeSettle();
    };

    const onFrameNavigated = (frame: Frame) => {
      if (frame !== page.mainFrame() || !isTerminalUrl(frame.url())) return;
      if (graceTimer) {
        clearTimeout(graceTimer);
        graceTimer = undefined;
      }
      terminalUrl = frame.url();
      domContentLoaded = false;
      loadCompleted = false;
      maybeSettle();
    };

    const onDomContentLoaded = () => {
      if (!terminalUrl) return;
      domContentLoaded = true;
      maybeSettle();
    };

    const onLoad = () => {
      if (!terminalUrl) return;
      loadCompleted = true;
      maybeSettle();
    };

    const timer = setTimeout(() => {
      const observed = observedTarget ?? "no matching request";
      fail(
        new Error(
          `Timed out waiting for navigation to ${target}; ` +
            `observed ${observed}; current URL ${page.url()}`,
        ),
      );
    }, 15000);
    timerRef.current = timer;

    page.on("request", onRequest);
    page.on("requestfinished", onRequestFinished);
    page.on("requestfailed", onRequestFailed);
    page.on("framenavigated", onFrameNavigated);
    page.on("domcontentloaded", onDomContentLoaded);
    page.on("load", onLoad);
  });

  return { settled };
}

test.beforeEach(async ({ request, baseURL, page }) => {
  watchApiFailures(page, "workflow");
  await authenticateAdmin(request, baseURL ?? undefined);
});

test("manage a link, share a device record, inspect it and delete it", async ({
  page,
  browser,
  baseURL,
  request,
}, info) => {
  const name = `Browser ${info.project.name} ${randomUUID().slice(0, 6)}`;
  await page.goto("/admin/smartlinks");
  await page.getByRole("button", { name: "Create Smartlink", exact: true }).click();
  const form = page.getByRole("form", { name: "Create Smartlink" });
  await form.getByLabel("Smartlink name").fill(name);
  await form.getByLabel("Destination URL").fill(destination);
  await form.getByLabel("Fallback URL on cancel").fill(fallback);
  const created = page.waitForResponse(
    (r) => r.url().endsWith("/api/admin/smartlinks") && r.request().method() === "POST",
  );
  await form.getByRole("button", { name: "Save Smartlink" }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const card = page
    .locator("article")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await expect(card.locator("code")).toBeVisible();
  const slug = new URL((await card.locator("code").innerText()).trim()).pathname.slice(
    3,
  );
  const id = new URL(
    (await card.getByRole("link", { name: "View records" }).getAttribute("href"))!,
    "http://localhost",
  ).searchParams.get("smartlink");
  expect(slug).toMatch(/^[\w-]{16}$/);
  const { viewport, userAgent, isMobile, hasTouch, deviceScaleFactor } =
    info.project.use;
  const visitorContext = await browser.newContext({
    baseURL,
    viewport,
    userAgent,
    isMobile,
    hasTouch,
    deviceScaleFactor,
    storageState: { cookies: [], origins: [] },
  });
  const visitor = await visitorContext.newPage();
  try {
    await expect(
      card.getByRole("button", { name: "Copy Smartlink URL" }),
    ).toBeVisible();
    if (info.project.name === "chromium") {
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL! });
      await card.getByRole("button", { name: "Copy Smartlink URL" }).click();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        (await card.locator("code").innerText()).trim(),
      );
    }
    await card.getByRole("button", { name: "Edit", exact: true }).click();
    const edit = page.getByRole("form", { name: "Edit Smartlink" });
    await edit.getByLabel("Destination URL").fill(destination + "#updated");
    await edit.getByLabel("Status").selectOption("inactive");
    await edit.getByRole("button", { name: "Save Smartlink" }).click();
    await expect(card.getByText("inactive", { exact: true })).toBeVisible();
    expect((await request.get(`/s/${slug}`)).status()).toBe(404);
    await card.getByRole("button", { name: "Edit", exact: true }).click();
    await edit.getByLabel("Destination URL").fill(destination);
    await edit.getByLabel("Status").selectOption("active");
    await edit.getByRole("button", { name: "Save Smartlink" }).click();
    await expect(card.getByText("active", { exact: true })).toBeVisible();
    let probes = 0;
    const calls: string[] = [];
    await visitor.exposeFunction("notifyHardwareRead", () => {
      probes++;
    });
    await visitor.addInitScript(() => {
      const d = Object.getOwnPropertyDescriptor(
        Navigator.prototype,
        "hardwareConcurrency",
      );
      if (d?.get)
        Object.defineProperty(Navigator.prototype, "hardwareConcurrency", {
          configurable: true,
          get() {
            void (
              window as unknown as { notifyHardwareRead: () => void }
            ).notifyHardwareRead();
            return d.get!.call(this);
          },
        });
    });
    visitor.on("request", (r) => {
      if (["/api/consent", "/api/collect"].includes(new URL(r.url()).pathname))
        calls.push(new URL(r.url()).pathname);
    });
    await installDestinationRoute(visitorContext);
    await visitor.goto(`/s/${slug}`);
    await expect(
      visitor.getByRole("heading", { name: "Opening your link" }),
    ).toBeVisible();
    await expect(
      visitor.getByText("destination.example", { exact: true }),
    ).toBeVisible();
    expect(
      (await visitorContext.cookies()).some(
        (cookie) => cookie.name === "smartlink_visitor",
      ),
    ).toBe(false);
    expect(calls).toEqual([]);
    await expect.poll(() => probes).toBe(0);
    await visitor.getByRole("link", { name: "Cancel / Go back" }).click();
    await expect(visitor).toHaveURL(/\/$/);
    expect(calls).toEqual([]);
    expect(probes).toBe(0);
    await visitor.goto(`/s/${slug}`);
    await visitor.waitForTimeout(1200);
    expect(calls).toEqual([]);
    expect(probes).toBe(0);
    const { settled: destinationNavigation } = await prepareExternalNavigation(
      visitor,
      destination,
    );
    const result = visitor.waitForResponse((r) => r.url().endsWith("/api/collect"));
    expect((await result).status()).toBe(200);
    await destinationNavigation;
    expect(calls).toEqual(["/api/consent", "/api/collect"]);
    expect(probes).toBeGreaterThan(0);
    expect(
      (await visitorContext.cookies()).some(
        (cookie) => cookie.name === "smartlink_visitor",
      ),
    ).toBe(true);
    const json = await request.get(`/api/admin/export?format=json&smartlink=${id}`);
    expect(json.status()).toBe(200);
    const rows = await json.json();
    expect(rows).toHaveLength(1);
    const [row, ...rest] = rows;
    expect(row.consent_status).toBe("accepted");
    expect(row.trust_score).toBeGreaterThanOrEqual(0);
    expect(row.trust_score).toBeLessThanOrEqual(100);
    expect(row.risk_explanation).toContain("/100");
    expect(row.trust_score_version).toBe("trust-v2.0");
    expect(row.trust_evidence_categories).toEqual(expect.any(Array));
    expect(row.fingerprint_v2_version).toBe("v2");
    expect(row.fingerprint_v2_signals).toEqual({});
    expect(row.advanced_signals).toEqual(
      expect.objectContaining({
        pointer: expect.any(Object),
        webgpu: expect.any(Object),
        privacy: expect.any(Object),
      }),
    );
    expect(row.vercel_metadata).toEqual({
      ipCountry: null,
      ipRegion: null,
      ipTimezone: null,
    });
    expect(row.vercel_metadata).not.toHaveProperty("ja3Digest");
    expect(row.vercel_metadata).not.toHaveProperty("ja4Digest");
    expect(row).not.toHaveProperty("fingerprint_v2_hash");
    await page.goto("/admin/smartlinks");
    await expect(card.locator(".link-stats")).toContainText("Full browser 100.0%");
    await expect(card.locator(".link-stats")).toContainText("Cancelled 0.0%");
    await expect(card.locator(".link-stats")).toContainText(
      "Average trust " + row.trust_score,
    );
    expect(row.consent_status).toBe("accepted");
    expect(row.viewport_width).toBeGreaterThan(0);
    expect(row.screen_width).toBeGreaterThan(0);
    expect(row.raw_user_agent.length).toBeGreaterThan(0);
    expect(row.detection_sources.screen_width).toBe("screen.width");
    await page.goto("/admin");
    const db = neon(process.env.SMARTLINK_TEST_DATABASE_URL!);
    const counts = (
      await db`SELECT count(*)::int AS total,count(*) FILTER(WHERE consent_status='accepted')::int AS accepted,count(*) FILTER(WHERE consent_status='declined')::int AS declined,count(*) FILTER(WHERE consent_status='server_only')::int AS server_only,count(distinct coalesce(visitor_cookie_hash,fingerprint_hash))::int AS devices, count(*) FILTER(WHERE duplicate_device)::int AS repeats,count(*) FILTER(WHERE risk_level IN ('High','Critical'))::int AS risky,(SELECT count(*)::int FROM smartlinks) AS links,(SELECT count(*)::int FROM smartlinks WHERE status='active') AS active,(SELECT count(*)::int FROM smartlinks WHERE status='inactive') AS disabled,(SELECT count(*)::int FROM smartlink_abuse_reports WHERE status='pending' AND expires_at>now()) AS pending_reports,(SELECT count(*)::int FROM smartlinks WHERE source='public_shortener') AS public_links,(SELECT count(*)::int FROM smartlinks WHERE source='admin_created') AS admin_links,(SELECT count(*)::int FROM smartlinks WHERE created_at >= date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AS links_today,(SELECT count(*)::int FROM smartlinks WHERE created_at >= date_trunc('week',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AS links_week,(SELECT count(*)::int FROM smartlinks WHERE created_at >= date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AS links_month,(SELECT count(*)::int FROM smartlink_clicks WHERE expires_at>now() AND clicked_at>=now()-interval '30 days') AS visits_month FROM smartlink_clicks WHERE expires_at>now()`
    )[0];
    for (const [title, value] of [
      ["Total links", counts.links],
      ["Admin-created links", counts.admin_links],
      ["Public short URLs", counts.public_links],
      ["Active links", counts.active],
      ["Disabled links", counts.disabled],
      ["Total visits", counts.total],
      ["Full browser visits", counts.accepted],
      ["Cancelled visits", counts.declined],
      ["Server-only visits", counts.server_only],
      ["Unique devices", counts.devices],
      ["Duplicate visits", counts.repeats],
      ["High or critical risk", counts.risky],
      ["Pending abuse reports", counts.pending_reports],
      ["Links created today", counts.links_today],
      ["Links created this week", counts.links_week],
      ["Visits in last 30 days", counts.visits_month],
    ] as const) {
      await expect(
        page
          .locator("article.metric")
          .filter({ has: page.getByRole("heading", { name: String(title) }) })
          .locator("strong"),
      ).toHaveText(Number(value).toLocaleString("en-US"));
    }
    const browserBucket = (
      await db`SELECT count(*)::int AS n FROM smartlink_clicks WHERE consent_status IN ('accepted','server_only') AND browser_name IS NOT DISTINCT FROM ${row.browser_name} AND expires_at>now()`
    )[0].n;
    const browserCard = page
      .locator("article.distribution")
      .filter({ has: page.getByRole("heading", { name: "Browser", exact: true }) });
    const browserItem = browserCard.getByRole("listitem").filter({
      has: page.getByText(row.browser_name ?? "Not Available", { exact: true }),
    });
    await expect(browserItem.locator("strong")).toHaveText(String(browserBucket));
    await page.goto(`/admin/records?smartlink=${id}`);
    await expect(
      page.getByRole("link", { name: `Open record ${row.id}` }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("link", { name: `Open record ${row.id}` }).click();
    await expect(
      page.getByRole("heading", { name: "Hardware Information" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Copy complete record" }),
    ).toBeVisible();
    if (info.project.name === "chromium") {
      await page.getByRole("button", { name: "Copy complete record" }).click();
      expect(
        JSON.parse(await page.evaluate(() => navigator.clipboard.readText())).id,
      ).toBe(row.id);
      await page
        .getByRole("button", { name: "Copy Complete User-Agent", exact: true })
        .click();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        row.raw_user_agent,
      );
    }
    for (const section of [
      "User-Agent",
      "Browser",
      "Application",
      "Operating System",
      "Device Information",
      "Screen Information",
      "Client Hints",
      "Detection Sources and Confidence",
      "Collection Timestamp",
    ])
      await expect(
        page.getByRole("heading", { name: section, exact: true }),
      ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/records$/);
    expect(
      await (await request.get(`/api/admin/export?smartlink=${id}&format=json`)).json(),
    ).toEqual(rest);
    await page.goto("/admin/smartlinks");
    page.once("dialog", (dialog) => dialog.accept());
    await card.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(card).toHaveCount(0);
    expect((await request.get(`/s/${slug}`)).status()).toBe(404);
  } finally {
    await visitorContext.close();
    await request.delete("/api/admin/smartlinks/" + id, {
      headers: same,
      data: { confirm: id },
    });
  }
});
test(
  "script-disabled and failed client collection fall back to server-only records",
  async ({ page, browser, request, baseURL }) => {
    const link = await newLink(request),
      path = `/s/${link.slug}`;
    const db = neon(process.env.SMARTLINK_TEST_DATABASE_URL!);
    try {
      const nojs = await browser.newContext({ javaScriptEnabled: false, baseURL });
      const plain = await nojs.newPage();
      const landing = destination;
      const setFallback = async (target: string) => {
        const saved = await request.patch("/api/admin/smartlinks/" + link.id, {
          headers: same,
          data: {
            name: link.name,
            status: "active",
            destination_url: destination,
            fallback_url: target,
          },
        });
        expect(saved.status()).toBe(204);
      };
      try {
        await installDestinationRoute(nojs);
        await setFallback(fallback);
        const rawOpening = await request.get(path);
        expect(rawOpening.status()).toBe(200);
        const rawOpeningHtml = await rawOpening.text();
        const noScriptBlock = /<noscript>([\s\S]*?)<\/noscript>/i.exec(
          rawOpeningHtml,
        );
        expect(noScriptBlock).not.toBeNull();
        expect(noScriptBlock?.[1]).toMatch(/<meta\b[^>]*http-equiv="refresh"/i);
        expect(noScriptBlock?.[1]).toMatch(
          /content="3;url=\/api\/continue\?opening=/i,
        );
        expect(noScriptBlock?.[1]).toMatch(/noscript=1/i);
        expect(
          await db`SELECT id FROM smartlink_clicks WHERE smartlink_id=${link.id}::uuid`,
        ).toHaveLength(0);
        const navigationRequests: string[] = [];
        plain.on("request", (navigationRequest) => {
          if (navigationRequest.isNavigationRequest()) {
            navigationRequests.push(navigationRequest.url());
          }
        });
        // The configured destination is intentionally a non-resolving test host.
        // Verify the browser issued the destination navigation request rather than
        // requiring DNS or a successful document load from that external host.
        await plain.goto(path, {
          waitUntil: "commit",
          timeout: 10000,
        });
        await expect
          .poll(() => navigationRequests, { timeout: 10000 })
          .toContain(landing);
        const serverOnly = (
          await db`SELECT consent_status,ip_address,user_agent,raw_payload,fingerprint_hash,trust_score,advanced_signals,visitor_cookie_hash,request_metadata FROM smartlink_clicks WHERE smartlink_id=${link.id}::uuid`
        )[0];
        expect(serverOnly).toMatchObject({
          consent_status: "server_only",
          raw_payload: null,
          fingerprint_hash: null,
          trust_score: null,
          advanced_signals: {},
        });
        expect(serverOnly.user_agent).toBeTruthy();
        expect(serverOnly.visitor_cookie_hash).toBeNull();
        expect(serverOnly.request_metadata).toEqual(
          expect.objectContaining({ clientHintHeaders: expect.any(Object) }),
        );
        const serverOnlyId = (
          await db`SELECT id FROM smartlink_clicks WHERE smartlink_id=${link.id}::uuid`
        )[0].id;
        await page.goto(`/admin/records/${serverOnlyId}`);
        await expect(
          page.getByRole("heading", { name: "Server-only visit" }),
        ).toBeVisible();
        await expect(
          page.getByText(
            /browser-only observations, screen details and fingerprints were not collected/i,
          ),
        ).toBeVisible();
      } finally {
        await nojs.close();
      }
      await setFallback(fallback);
      await installDestinationRoute(page.context());
      await page.route("**/api/collect", async (r) => {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        try {
          await r.fulfill({ status: 503, body: "Unavailable" });
        } catch {
          // The client is expected to abort the delayed request at its submission cap.
        }
      });
      const started = Date.now();
      const { settled: fallbackNavigation } = await prepareExternalNavigation(
        page,
        destination,
      );
      await page.goto(path);
      await fallbackNavigation;
      expect(Date.now() - started).toBeLessThan(7000);
      const failedClient = (
        await db`SELECT consent_status,raw_payload,fingerprint_hash,advanced_signals FROM smartlink_clicks WHERE smartlink_id=${link.id}::uuid ORDER BY clicked_at DESC LIMIT 1`
      )[0];
      expect(failedClient).toMatchObject({
        consent_status: "server_only",
        raw_payload: null,
        fingerprint_hash: null,
        advanced_signals: {},
      });
    } finally {
      await request.delete("/api/admin/smartlinks/" + link.id, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  },
);

test(
  "public homepage and account-free shortener use the unified opening notice",
  async ({ browser, page, baseURL, request }, info) => {
    const visitorContext = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
      viewport: info.project.use.viewport,
      userAgent: info.project.use.userAgent,
      isMobile: info.project.use.isMobile,
      hasTouch: info.project.use.hasTouch,
      deviceScaleFactor: info.project.use.deviceScaleFactor,
    });
    const visitorAppOrigin = new URL(baseURL ?? "http://127.0.0.1:3000").origin;
    await visitorContext.route("**/api/shortener**", async (route) => {
      if (new URL(route.request().url()).origin !== visitorAppOrigin) {
        await route.continue();
        return;
      }
      await route.continue({
        headers: {
          ...route.request().headers(),
          "x-smartlink-test-public-shortener-scope": publicShortenerTestScope(info),
        },
      });
    });
    const visitor = await visitorContext.newPage();
    const observedCalls: string[] = [];
    const observedRequests: Array<{ path: string; method: string }> = [];
    const customAlias = createUniqueCustomAlias();
    let linkId = "";
    const linkIds: string[] = [];
    visitor.on("request", (req) => {
      const path = new URL(req.url()).pathname;
      if (path.startsWith("/api/")) {
        observedCalls.push(path);
        observedRequests.push({ path, method: req.method() });
      }
    });

    try {
      const templateCatalogueResponse = visitor.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/link-templates" &&
          response.request().method() === "GET",
      );
      const home = await visitor.goto("/");
      expect(home?.headers()["cache-control"]).toContain("no-store");
      await expect(
        visitor.locator(".public-footer").getByRole("link", { name: "Privacy Policy" }),
      ).toBeVisible();
      const userAgentCard = visitor
        .locator(".request-info-card")
        .filter({
          has: visitor.getByRole("heading", {
            name: "Your User-Agent",
            exact: true,
          }),
        });
      await expect(
        userAgentCard.getByRole("button", { name: "Copy User-Agent" }),
      ).toBeVisible();
      expect((await userAgentCard.locator("code").innerText()).trim()).toBe(
        await visitor.evaluate(() => navigator.userAgent),
      );
      const ipCard = visitor.locator(".request-info-card").filter({
        has: visitor.getByRole("heading", { name: "Your public IP address" }),
      });
      await expect(ipCard).toContainText("Not available");
      const templateCatalogue = await templateCatalogueResponse;
      expect(templateCatalogue.status()).toBe(200);
      // The public Link Generator intentionally loads the database-published
      // template IDs. No other API request is expected merely from opening home.
      expect(observedRequests).toEqual([
        { path: "/api/link-templates", method: "GET" },
      ]);
      expect(observedCalls).toEqual(["/api/link-templates"]);

      await visitor
        .getByLabel("URL Shortener Destination URL", { exact: true })
        .fill(destination);
      await visitor.getByLabel("Custom short code (optional)").fill(customAlias);
      await expect(visitor.locator(".availability")).toHaveText("Available");
      const aliasLabel = visitor.getByLabel("Custom short code (optional)");
      const availabilityPosition = await visitor
        .locator(".availability")
        .evaluate((el) => {
          const box = el.getBoundingClientRect();
          return box.top;
        });
      const aliasPosition = await aliasLabel.evaluate(
        (el) => el.getBoundingClientRect().top,
      );
      expect(availabilityPosition).toBeLessThan(aliasPosition);

      const createdResponse = visitor.waitForResponse(
        (response) =>
          response.url().endsWith("/api/shortener") &&
          response.request().method() === "POST",
      );
      await visitor.getByRole("button", { name: "Shorten URL" }).click();
      const response = await createdResponse;
      expect(response.status()).toBe(201);
      const created = (await response.json()) as { slug: string; shortUrl: string };
      expect(created.slug).toBe(customAlias);
      expect(new URL(created.shortUrl).pathname).toBe(`/${customAlias}`);
      expect(created).not.toHaveProperty("internalNumber");
      await expect(
        visitor.getByRole("heading", { name: "Your short URL is ready" }),
      ).toBeVisible();
      await expect(visitor.getByText(created.shortUrl)).toBeVisible();

      await visitor.getByRole("button", { name: "Shorten another URL" }).click();
      await visitor
        .getByLabel("URL Shortener Destination URL", { exact: true })
        .fill(destination);
      const caseVariant = [...customAlias]
        .map((character) =>
          character === character.toLowerCase()
            ? character.toUpperCase()
            : character.toLowerCase(),
        )
        .join("");
      await visitor.getByLabel("Custom short code (optional)").fill(caseVariant);
      await expect(visitor.locator(".availability")).toHaveText("Not available");
      const caseVariantAvailability = await request.get(
        `/api/shortener/availability?slug=${encodeURIComponent(caseVariant)}`,
      );
      expect(await caseVariantAvailability.json()).toMatchObject({
        available: false,
        valid: true,
      });
      await visitor.getByLabel("Custom short code (optional)").fill("a_dj");
      await expect(visitor.locator(".availability")).toHaveText(
        "Invalid short code.",
      );
      await visitor.getByLabel("Custom short code (optional)").fill("admin");
      await expect(visitor.locator(".availability")).toHaveText(
        "Invalid short code.",
      );
      const reservedAvailability = await request.get(
        "/api/shortener/availability?slug=admin",
      );
      expect(await reservedAvailability.json()).toMatchObject({
        available: false,
        valid: false,
      });
      await visitor.route("**/api/shortener/availability*", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 500));
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { "Cache-Control": "private, no-store" },
          body: JSON.stringify({ available: true, valid: true }),
        });
      });
      await visitor.getByLabel("Custom short code (optional)").fill("dHj4");
      await expect(
        visitor.locator(".availability"),
      ).toHaveText("Checking availability…");
      await expect(visitor.locator(".availability")).toHaveText("Available");
      await visitor.unroute("**/api/shortener/availability*");
      await visitor.route("**/api/shortener/availability*", (route) => route.abort());
      await visitor.getByLabel("Custom short code (optional)").fill("HjK4");
      await expect(visitor.locator(".availability")).toContainText(
        "Could not check availability",
      );
      await visitor.unroute("**/api/shortener/availability*");

      const db = neon(process.env.SMARTLINK_TEST_DATABASE_URL!);
      const stored = (
        await db`SELECT id,name,source,internal_number,is_custom_alias FROM smartlinks WHERE slug=${created.slug}`
      )[0];
      linkId = stored.id;
      linkIds.push(linkId);
      expect(stored).toMatchObject({
        name: expect.stringMatching(/^Link [1-9]\d*$/),
        source: "public_shortener",
        is_custom_alias: true,
      });
      expect(Number(stored.internal_number)).toBeGreaterThan(0);

      const duplicateAlias = await visitor.evaluate(
        async ({ target, alias }) => {
          const response = await fetch("/api/shortener", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ destination_url: target, alias }),
          });
          return { status: response.status, body: await response.json() };
        },
        { target: destination, alias: customAlias },
      );
      expect(duplicateAlias.status).toBe(409);
      expect(duplicateAlias.body).not.toHaveProperty("shortUrl");

      const automaticResult = await visitor.evaluate(async (target) => {
        const response = await fetch("/api/shortener", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ destination_url: target }),
        });
        return { status: response.status, body: await response.json() };
      }, destination);
      expect(automaticResult.status).toBe(201);
      expect(isValidAutomaticSlug(automaticResult.body.slug)).toBe(true);
      expect(new URL(automaticResult.body.shortUrl).pathname).toBe(
        `/${automaticResult.body.slug}`,
      );
      const automaticStored = (
        await db`SELECT id,name,internal_number,source,is_custom_alias FROM smartlinks WHERE slug=${automaticResult.body.slug}`
      )[0];
      linkIds.push(automaticStored.id);
      expect(automaticStored).toMatchObject({
        name: expect.stringMatching(/^Link [1-9]\d*$/),
        source: "public_shortener",
        is_custom_alias: false,
      });
      expect(Number(automaticStored.internal_number)).toBeGreaterThan(
        Number(stored.internal_number),
      );

      await installDestinationRoute(visitorContext);
      const previewResponse = await request.get(created.shortUrl);
      expect(previewResponse.status()).toBe(200);
      const previewHtml = await previewResponse.text();
      const previewHead = previewHtml.slice(0, previewHtml.indexOf("</head>"));
      expect(previewHead).not.toContain("destination.example");
      expect(previewHead).not.toContain(stored.name);

      await visitor.goto(created.shortUrl);
      await expect(
        visitor.getByRole("heading", { name: "Opening your link" }),
      ).toBeVisible();
      await expect(
        visitor.getByText("destination.example", { exact: true }),
      ).toBeVisible();
      expect(
        (await visitor.context().cookies()).some(
          (cookie) => cookie.name === "smartlink_visitor",
        ),
      ).toBe(false);
      await expect(visitor.locator("body")).not.toContainText(stored.name);
      expect(observedCalls).toContain("/api/shortener");
      await visitor.getByRole("link", { name: "Cancel / Go back" }).click();
      await expect(visitor).toHaveURL(/\/$/);
      expect(observedCalls.filter((path) => ["/api/collect", "/api/consent"].includes(path))).toHaveLength(0);

      const cancelledRecords = await db`
        SELECT count(*)::int AS n
        FROM smartlink_clicks
        WHERE smartlink_id=${linkId}::uuid
      `;
      expect(cancelledRecords[0].n).toBe(0);
      const noticeCount = await db`SELECT notice_openings FROM smartlinks WHERE id=${linkId}::uuid`;
      expect(Number(noticeCount[0].notice_openings)).toBe(0);
      expect(
        (await visitor.context().cookies()).some(
          (cookie) => cookie.name === "smartlink_visitor",
        ),
      ).toBe(false);

      await visitor.goto("/");
      const reportResponse = await visitor.evaluate(async (slug) => {
        const response = await fetch("/api/shortener/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug,
            reason: "phishing",
            details: "This is a test report.",
          }),
        });
        return { status: response.status, body: await response.json() };
      }, created.slug);
      expect(reportResponse.status).toBe(201);
      expect(reportResponse.body.submitted).toBe(true);

      await page.goto("/admin/smartlinks");
      const publicCard = page.locator("article.link-card").filter({
        has: page.getByRole("heading", { name: stored.name, exact: true }),
      });
      await expect(publicCard).toContainText("Public shortener");
      await expect(publicCard.locator("code")).toContainText(`/${customAlias}`);

      await page.goto("/admin/reports");
      const reportCard = page
        .locator("article.report-card")
        .filter({ hasText: customAlias });
      await expect(reportCard).toContainText("phishing");
      const activeRevisionRow = (
        await db`SELECT link_revision FROM smartlinks WHERE id=${linkId}::uuid`
      )[0] as { link_revision: number };
      const activeRevision = Number(activeRevisionRow.link_revision);
      const reportId = (await reportCard.getAttribute("data-report-id")) ?? "";
      expect(reportId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      const disableResponsePromise = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname ===
            `/api/admin/reports/${reportId}/disable` &&
          response.request().method() === "POST",
      );
      page.once("dialog", (dialog) => dialog.accept());
      await reportCard.getByRole("button", { name: "Disable link" }).click();
      const disableResponse = await disableResponsePromise;
      expect(
        disableResponse.status(),
        `Disable Link endpoint returned ${disableResponse.status()}`,
      ).toBe(204);
      await expect(reportCard).toContainText("reviewed");
      const disabledRows = await db`
        SELECT s.status,s.link_revision,r.status AS report_status,
          (SELECT count(*)::int FROM admin_audit_events a
           WHERE a.target_abuse_report_id=r.id
             AND a.action='smartlink_disabled_for_abuse') AS disable_audit_count
        FROM smartlinks s
        JOIN smartlink_abuse_reports r ON r.smartlink_id=s.id
        WHERE s.id=${linkId}::uuid AND r.id=${reportId}::uuid
        LIMIT 1
      `;
      const disabledState = disabledRows[0] as
        | {
            status: string;
            link_revision: number;
            report_status: string;
            disable_audit_count: number;
          }
        | undefined;
      expect(disabledState).toMatchObject({
        status: "inactive",
        report_status: "reviewed",
        disable_audit_count: 1,
      });
      expect(Number(disabledState?.link_revision)).toBe(activeRevision + 1);
      const disabled = await visitor.goto(created.shortUrl);
      expect(disabled?.status()).toBe(404);
      const legacyDisabled = await visitor.goto(
        new URL(`/s/${created.slug}`, created.shortUrl).href,
      );
      expect(legacyDisabled?.status()).toBe(404);
    } finally {
      for (const id of linkIds) {
        await request.delete(`/api/admin/smartlinks/${id}`, {
          headers: same,
          data: { confirm: id },
        });
      }
      await visitorContext.close();
    }
  },
);

test(
  "three-second notice collects only after completion; cancel and close create no records",
  async ({ browser, baseURL, request }) => {
    const link = await newLink(request);
    const db = neon(process.env.SMARTLINK_TEST_DATABASE_URL!);
    const context = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
      extraHTTPHeaders: { "Accept-Language": "en-GB,en;q=0.9" },
    });
    try {
      const visitor = await context.newPage();
      const calls: string[] = [];
      visitor.on("request", (r) => {
        const path = new URL(r.url()).pathname;
        if (path === "/api/collect" || path === "/api/consent") calls.push(path);
      });
      const token = await opening(request, link.slug);
      const path = `/api/continue?opening=${encodeURIComponent(token)}`;
      const premature = await request.get(path, { maxRedirects: 0 });
      expect(premature.status()).toBe(403);
      const direct = await request.get(`${path}&fallback=1`, { maxRedirects: 0 });
      expect(direct.status()).toBe(302);
      expect(direct.headers().location).toBe(destination);
      expect(await direct.text()).toBe("");
      const cancelledFallback = await request.get(
        `${path}&cancel=1`,
        { maxRedirects: 0 },
      );
      expect(cancelledFallback.status()).toBe(302);
      expect(cancelledFallback.headers().location).toBe(fallback);

      await installDestinationRoute(context);
      const { settled: acceptedNavigation } = await prepareExternalNavigation(
        visitor,
        destination,
      );
      await visitor.goto(`/s/${link.slug}`);
      await expect(
        visitor.getByRole("heading", { name: "Opening your link" }),
      ).toBeVisible();
      await expect(
        visitor.getByText(
          /If you let the countdown finish, device and visit data will be collected/,
        ),
      ).toBeVisible();
      await expect(
        visitor.getByText(
          /Cancel or close this page before the countdown ends/,
        ),
      ).toBeVisible();
      await expect(visitor.getByRole("progressbar")).toBeVisible();
      await expect(visitor.getByRole("link", { name: "Privacy Policy" })).toBeVisible();
      await expect(
        visitor.getByText("destination.example", { exact: true }),
      ).toBeVisible();
      await visitor.waitForTimeout(1200);
      expect(calls).toEqual([]);
      expect(
        (
          await db`SELECT count(*)::int AS n FROM smartlink_clicks WHERE smartlink_id=${link.id}::uuid`
        )[0].n,
      ).toBe(0);
      await acceptedNavigation;
      expect(calls).toEqual(["/api/consent", "/api/collect"]);
      const accepted = (
        await db`SELECT consent_status,fingerprint_hash,advanced_signals,visitor_cookie_hash,request_metadata FROM smartlink_clicks WHERE smartlink_id=${link.id}::uuid`
      )[0];
      expect(accepted.consent_status).toBe("accepted");
      expect(accepted.fingerprint_hash).toMatch(/^[a-f0-9]{64}$/);
      expect(accepted.visitor_cookie_hash).toMatch(/^[a-f0-9]{64}$/);
      expect(accepted.request_metadata).toEqual(
        expect.objectContaining({
          acceptLanguage: expect.any(String),
          clientHintHeaders: expect.any(Object),
        }),
      );

      await visitor.goto(`/s/${link.slug}`);
      await expect(visitor.getByRole("heading", { name: "Opening your link" })).toBeVisible();
      await visitor.getByRole("link", { name: "Cancel / Go back" }).click();
      await expect(visitor).toHaveURL(/\/$/);
      const afterCancel = await db`SELECT consent_status FROM smartlink_clicks WHERE smartlink_id=${link.id}::uuid ORDER BY clicked_at`;
      expect(afterCancel).toHaveLength(1);
      expect(afterCancel[0].consent_status).toBe("accepted");
      const noticeCountAfterCancel = await db`SELECT notice_openings FROM smartlinks WHERE id=${link.id}::uuid`;
      expect(Number(noticeCountAfterCancel[0].notice_openings)).toBe(1);

      await visitor.goto(`/s/${link.slug}`);
      await visitor.waitForTimeout(700);
      await visitor.close();
      expect(calls).toEqual(["/api/consent", "/api/collect"]);
      expect(
        (
          await db`SELECT count(*)::int AS n FROM smartlink_clicks WHERE smartlink_id=${link.id}::uuid`
        )[0].n,
      ).toBe(1);
    } finally {
      await context.close();
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  },
);

test(
  "repeat clicks share an HMACed visitor cookie and retain request Client Hints",
  async ({ request, page }) => {
    const first = await newLink(request);
    const second = await newLink(request);
    try {
      const collectVisit = async (slug: string) => {
        const token = await opening(request, slug, {
          Referer: "https://referrer.example/campaign",
        });
        const grant = await accept(request, token);
        const response = await request.post("/api/collect", {
          headers: {
            ...same,
            "X-Smartlink-Consent": grant,
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/132.0.0.0 Safari/537.36",
            "Accept-Language": "en-GB,en;q=0.9",
            "Sec-CH-UA": '"Chromium";v="132", "Google Chrome";v="132"',
            "Sec-CH-UA-Platform": '"Linux"',
            "Sec-CH-UA-Arch": '"x86"',
            "Sec-CH-UA-Bitness": '"64"',
          },
          data: { memory: 8, cores: 8, touch: 0 },
        });
        expect(response.status()).toBe(200);
      };
      await collectVisit(first.slug);
      await collectVisit(second.slug);
      const db = neon(process.env.SMARTLINK_TEST_DATABASE_URL!);
      const rows = await db`SELECT visitor_cookie_hash,request_metadata,client_hints FROM smartlink_clicks WHERE smartlink_id IN (${first.id}::uuid,${second.id}::uuid) ORDER BY clicked_at`;
      expect(rows).toHaveLength(2);
      expect(rows[0].visitor_cookie_hash).toMatch(/^[a-f0-9]{64}$/);
      expect(rows[1].visitor_cookie_hash).toBe(rows[0].visitor_cookie_hash);
      expect(rows[0].request_metadata).toMatchObject({
        acceptLanguage: "en-GB,en;q=0.9",
        referrer: "https://referrer.example/campaign",
        clientHintHeaders: expect.objectContaining({
          "sec-ch-ua": expect.stringContaining("Chromium"),
          "sec-ch-ua-platform": '"Linux"',
        }),
      });
      expect(rows[0].client_hints.platform).toBe("Linux");
      await page.goto(`/admin/devices?q=${rows[0].visitor_cookie_hash.slice(0, 12)}`);
      await expect(page.getByText("First-party visitor cookie").first()).toBeVisible();
      await page
        .getByRole("link", {
          name: new RegExp(rows[0].visitor_cookie_hash.slice(0, 12)),
        })
        .click();
      await expect(
        page.getByText("Grouping method: First-party visitor cookie"),
      ).toBeVisible();
    } finally {
      for (const link of [first, second])
        await request.delete(`/api/admin/smartlinks/${link.id}`, {
          headers: same,
          data: { confirm: link.id },
        });
    }
  },
);

