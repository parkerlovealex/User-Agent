import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { destination, fallback, newLink, same } from "./helpers";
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
      visitor.getByRole("heading", { name: "Share device information?" }),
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
      click_reference: null,
    });
    expect(row.trust_score).toBeGreaterThanOrEqual(0);
    expect(row.trust_score).toBeLessThanOrEqual(100);
    expect(row.risk_explanation).toContain("/100");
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
      await db`SELECT count(*)::int AS total,count(*) FILTER(WHERE consent_status='accepted')::int AS accepted,count(*) FILTER(WHERE consent_status='declined')::int AS declined,count(distinct fingerprint_hash)::int AS devices, count(*) FILTER(WHERE duplicate_device)::int AS repeats,count(*) FILTER(WHERE risk_level IN ('High','Critical'))::int AS risky,(SELECT count(*)::int FROM smartlinks WHERE status='active') AS active FROM smartlink_clicks WHERE expires_at>now()`
    )[0];
    for (const [title, value] of [
      ["Consented records", counts.accepted],
      ["Total visits", counts.total],
      ["Declined visits", counts.declined],
      ["Unique devices", counts.devices],
      ["Duplicate visits", counts.repeats],
      ["High or critical risk", counts.risky],
      ["Active Smartlinks", counts.active],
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
        plain.getByRole("heading", { name: "Device data and privacy" }),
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
