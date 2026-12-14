import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { destination, fallback, newLink, same } from "./helpers";
import { isValidAutomaticSlug } from "../src/lib/shortener-shared";

function createUniqueCustomAlias() {
  return `A${randomUUID().replaceAll("-", "").slice(0, 6)}`;
}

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
  await form.getByLabel("Fallback URL on decline").fill(fallback);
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
    await visitor.route("https://destination.example/**", (r) =>
      r.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<title>Destination</title>",
      }),
    );
    await visitor.goto(`/s/${slug}`);
    await expect(
      visitor.getByRole("heading", {
        name: "Choose whether to share device information",
      }),
    ).toBeVisible();
    expect(probes).toBe(0);
    expect(calls).toEqual([]);
    await visitor.getByRole("button", { name: "Continue without sharing" }).click();
    await expect(visitor).toHaveURL(fallback);
    expect(probes).toBe(0);
    expect(calls).toEqual(["/api/consent"]);
    await visitor.goto(`/s/${slug}`);
    const result = visitor.waitForResponse((r) => r.url().endsWith("/api/collect"));
    await visitor.getByRole("button", { name: "Accept and continue" }).click();
    expect((await result).status()).toBe(200);
    await expect(visitor).toHaveURL(destination);
    expect(calls).toEqual(["/api/consent", "/api/consent", "/api/collect"]);
    expect(probes).toBeGreaterThan(0);
    const json = await request.get(`/api/admin/export?format=json&smartlink=${id}`);
    expect(json.status()).toBe(200);
    const [row, ...rest] = await json.json();
    expect(rest).toHaveLength(1);
    expect(rest[0]).toMatchObject({
      consent_status: "declined",
      fingerprint_hash: null,
      raw_user_agent: null,
      ip_address: null,
      raw_payload: null,
      trust_score: null,
      trust_score_version: null,
      trust_evidence_categories: [],
      fingerprint_v2_version: null,
      fingerprint_v2_available: false,
      fingerprint_v2_duplicate_candidate: false,
      fingerprint_v2_match_count: 0,
      fingerprint_v2_signal_count: 0,
      fingerprint_v2_signals: {},
      advanced_signals: {},
      vercel_metadata: {},
      click_reference: null,
    });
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
    await expect(card.locator(".link-stats")).toContainText("Consent 50.0%");
    await expect(card.locator(".link-stats")).toContainText("Decline 50.0%");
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
      await db`SELECT count(*)::int AS total,count(*) FILTER(WHERE consent_status='accepted')::int AS accepted,count(*) FILTER(WHERE consent_status='declined')::int AS declined,count(distinct fingerprint_hash)::int AS devices, count(*) FILTER(WHERE duplicate_device)::int AS repeats,count(*) FILTER(WHERE risk_level IN ('High','Critical'))::int AS risky,(SELECT count(*)::int FROM smartlinks) AS links,(SELECT count(*)::int FROM smartlinks WHERE status='active') AS active,(SELECT count(*)::int FROM smartlinks WHERE status='inactive') AS disabled,(SELECT count(*)::int FROM smartlink_abuse_reports WHERE status='pending' AND expires_at>now()) AS pending_reports,(SELECT count(*)::int FROM smartlinks WHERE source='public_shortener') AS public_links,(SELECT count(*)::int FROM smartlinks WHERE source='admin_created') AS admin_links,(SELECT count(*)::int FROM smartlinks WHERE created_at >= date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AS links_today,(SELECT count(*)::int FROM smartlinks WHERE created_at >= date_trunc('week',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AS links_week,(SELECT count(*)::int FROM smartlinks WHERE created_at >= date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AS links_month,(SELECT count(*)::int FROM smartlink_clicks WHERE expires_at>now() AND clicked_at>=now()-interval '30 days') AS visits_month FROM smartlink_clicks WHERE expires_at>now()`
    )[0];
    for (const [title, value] of [
      ["Total links", counts.links],
      ["Admin-created links", counts.admin_links],
      ["Public short URLs", counts.public_links],
      ["Active links", counts.active],
      ["Disabled links", counts.disabled],
      ["Total visits", counts.total],
      ["Accepted visits", counts.accepted],
      ["Declined visits", counts.declined],
      ["Unique devices", counts.devices],
      ["Duplicate visits", counts.repeats],
      ["High or critical risk", counts.risky],
      ["Pending abuse reports", counts.pending_reports],
      ["Links created today", counts.links_today],
      ["Links created this week", counts.links_week],
      ["Links created this month", counts.links_month],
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
      await db`SELECT count(*)::int AS n FROM smartlink_clicks WHERE consent_status='accepted' AND browser_name IS NOT DISTINCT FROM ${row.browser_name} AND expires_at>now()`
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
test("decline with scripts disabled and continue across collection failures", async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  const link = await newLink(request),
    path = `/s/${link.slug}`;
  try {
    const nojs = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const plain = await nojs.newPage();
    // Follow the real 303 across origins. Network interception can miss HTTP redirect hops.
    const landing = "http://127.0.0.1:3001/privacy?choice=declined";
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
      await setFallback(landing);
      await plain.goto(path);
      const response = plain.waitForResponse((r) => r.url().endsWith("/api/consent"));
      await plain.getByRole("button", { name: "Continue without sharing" }).click();
      expect((await response).status()).toBe(303);
      await expect(plain).toHaveURL(landing);
      await expect(
        plain.getByRole("heading", {
          name: "Privacy, consent and signal catalog",
        }),
      ).toBeVisible();
    } finally {
      await nojs.close();
    }
    await setFallback(fallback);
    await page.route("https://destination.example/**", (r) =>
      r.fulfill({ contentType: "text/html", body: "<title>Done</title>" }),
    );
    await page.route("**/api/collect", (r) =>
      r.fulfill({ status: 503, body: "Unavailable" }),
    );
    await page.goto(path);
    await page.getByRole("button", { name: "Accept and continue" }).click();
    await expect(page).toHaveURL(fallback);
    await page.route("**/api/consent", () => {});
    await page.goto(path);
    await page.getByRole("button", { name: "Accept and continue" }).click();
    await expect(page).toHaveURL(fallback, { timeout: 7000 });
    expect(
      await (
        await request.get(`/api/admin/export?format=json&smartlink=${link.id}`)
      ).json(),
    ).toEqual([
      expect.objectContaining({
        consent_status: "declined",
        fingerprint_hash: null,
        raw_payload: null,
      }),
    ]);
  } finally {
    await request.delete("/api/admin/smartlinks/" + link.id, {
      headers: same,
      data: { confirm: link.id },
    });
  }
});

test("public homepage and account-free shortener use the unified consent workflow", async ({
  browser,
  page,
  baseURL,
  request,
}, info) => {
  const visitorContext = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: info.project.use.viewport,
    userAgent: info.project.use.userAgent,
    isMobile: info.project.use.isMobile,
    hasTouch: info.project.use.hasTouch,
    deviceScaleFactor: info.project.use.deviceScaleFactor,
  });
  const visitor = await visitorContext.newPage();
  const observedCalls: string[] = [];
  const customAlias = createUniqueCustomAlias();
  let linkId = "";
  const linkIds: string[] = [];
  visitor.on("request", (req) => {
    const path = new URL(req.url()).pathname;
    if (path.startsWith("/api/")) observedCalls.push(path);
  });

  try {
    const home = await visitor.goto("/");
    expect(home?.headers()["cache-control"]).toContain("no-store");
    await expect(
      visitor.getByRole("heading", { name: "Check your User-Agent and IP address" }),
    ).toBeVisible();
    const userAgentCard = visitor
      .locator(".request-info-card")
      .filter({ has: visitor.getByRole("heading", { name: "Your User-Agent" }) });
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
    expect(observedCalls).toEqual([]);

    await visitor.getByLabel("Destination URL").fill(destination);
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
    await visitor.getByLabel("Destination URL").fill(destination);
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
    await expect(visitor.locator(".availability")).toContainText(
      "4–7 letters or numbers",
    );
    await visitor.getByLabel("Custom short code (optional)").fill("admin");
    await expect(visitor.locator(".availability")).toContainText("Reserved paths");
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
    await expect(visitor.locator(".availability")).toHaveText("Checking availability…");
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

    await visitor.route("https://destination.example/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<title>Destination</title>",
      }),
    );
    await visitor.goto(created.shortUrl);
    await expect(
      visitor.getByRole("heading", {
        name: "Choose whether to share device information",
      }),
    ).toBeVisible();
    await expect(
      visitor.getByText("destination.example", { exact: true }),
    ).toBeVisible();
    await expect(visitor.locator("body")).not.toContainText(stored.name);
    const socialMetadata = await visitor.evaluate(() =>
      Array.from(
        document.querySelectorAll('meta[property^="og:"],meta[name^="twitter:"]'),
      )
        .map((meta) => meta.getAttribute("content") ?? "")
        .join(" "),
    );
    expect(socialMetadata).not.toContain("destination.example");
    expect(observedCalls).toContain("/api/shortener");
    expect(observedCalls).not.toContain("/api/collect");

    await visitor.getByRole("button", { name: "Continue without sharing" }).click();
    await expect(visitor).toHaveURL(destination);
    expect(observedCalls.filter((path) => path === "/api/collect")).toHaveLength(0);

    const declined = (
      await db`SELECT consent_status,raw_user_agent,ip_address,fingerprint_hash,trust_score,advanced_signals,vercel_metadata FROM smartlink_clicks WHERE smartlink_id=${linkId}::uuid`
    )[0];
    expect(declined).toMatchObject({
      consent_status: "declined",
      raw_user_agent: null,
      ip_address: null,
      fingerprint_hash: null,
      trust_score: null,
      advanced_signals: {},
      vercel_metadata: {},
    });

    await visitor.goto(created.shortUrl);
    await visitor.getByRole("button", { name: "Report this link" }).click();
    await visitor
      .getByLabel("Additional details (optional)")
      .fill("This is a test report.");
    await visitor.getByRole("button", { name: "Submit report" }).click();
    await expect(visitor.locator(".abuse-report [role='status']")).toContainText(
      "submitted for review",
    );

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
    page.once("dialog", (dialog) => dialog.accept());
    await reportCard.getByRole("button", { name: "Disable link" }).click();
    await expect(reportCard).toContainText("reviewed");
    const disabled = await visitor.goto(created.shortUrl);
    expect(disabled?.status()).toBe(404);
  } finally {
    for (const id of linkIds) {
      await request.delete(`/api/admin/smartlinks/${id}`, {
        headers: same,
        data: { confirm: id },
      });
    }
    await visitorContext.close();
  }
});
