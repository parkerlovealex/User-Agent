import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import {
  accept,
  authenticateAdmin,
  expect,
  fallback,
  newLink,
  opening,
  origin,
  same,
  test,
} from "./helpers";
const sql = () => neon(process.env.SMARTLINK_TEST_DATABASE_URL!);

test.beforeEach(async ({ request, baseURL }) => {
  await authenticateAdmin(request, baseURL ?? undefined);
});
test("owner uses the sign-in form, settings and searchable records on a small screen", async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({
    baseURL: origin,
    viewport: { width: 360, height: 800 },
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage(),
    link = await newLink(request),
    db = sql();
  const baseline = (
    await db`SELECT notice_extra,retention_days,collection_enabled FROM smartlink_settings`
  )[0];
  const message = "Compatibility trial " + randomUUID().slice(0, 8);
  try {
    await page.goto("/admin/login");
    await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
    await page.getByLabel("Owner email").fill("owner@example.test");
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env.SMARTLINK_TEST_ADMIN_PASSWORD!);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Dashboard", exact: true }),
    ).toBeVisible();
    const verifyMetricGrid = async (columns: number) => {
      const geometry = await page
        .locator(".dashboard-metrics .metric")
        .evaluateAll((cards) =>
          cards.map((card) => {
            const rect = card.getBoundingClientRect();
            return [Math.round(rect.top), Math.round(rect.height)];
          }),
        );
      expect(geometry).toHaveLength(16);
      const rows = new Map<number, number>();
      for (const [top] of geometry) rows.set(top, (rows.get(top) ?? 0) + 1);
      expect([...rows.values()]).toEqual(
        Array.from({ length: 16 / columns }, () => columns),
      );
      expect(new Set(geometry.map(([, height]) => height)).size).toBe(1);
    };
    await verifyMetricGrid(2);
    await page.setViewportSize({ width: 1280, height: 800 });
    await verifyMetricGrid(4);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await page.getByLabel("Additional collection notice").fill(message);
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("Settings saved.", { exact: true })).toBeVisible();
    const notice = await request.get(`/s/${link.slug}`);
    expect(await notice.text()).toContain(message);
    const grant = await accept(request, await opening(request, link.slug));
    expect(
      (
        await request.post("/api/collect", {
          headers: {
            ...same,
            "X-Smartlink-Consent": grant,
            "User-Agent": "Mozilla/5.0 Firefox/133.5",
          },
          data: { memory: 4 },
        })
      ).status(),
    ).toBe(200);
    await page.getByRole("link", { name: "Visits", exact: true }).click();
    await page.getByLabel("Search records").fill(link.name);
    await page
      .getByRole("combobox", { name: "Smartlink", exact: true })
      .selectOption(link.id);
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("smartlink"))
      .toBe(link.id);
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await page.getByText("More filters", { exact: true }).click();
    await page.getByLabel("Browser version", { exact: true }).fill("absent");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByText("No records match this selection.")).toBeVisible();
    await page.getByRole("link", { name: "Clear", exact: true }).click();
    await expect(page.locator("tbody tr").filter({ hasText: link.name })).toHaveCount(
      1,
    );
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await page
      .getByRole("main")
      .getByRole("button", { name: "Sign out", exact: true })
      .click();
    await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
  } finally {
    await context.close();
    await request.patch("/api/admin/settings", { headers: same, data: baseline });
    await request.delete("/api/admin/smartlinks/" + link.id, {
      headers: same,
      data: { confirm: link.id },
    });
  }
});
test("admin authorization, removed routes, origin checks and headers", async ({
  playwright,
  request,
}) => {
  const guest = await playwright.request.newContext({
    baseURL: origin,
    storageState: { cookies: [], origins: [] },
  });
  try {
    for (const url of [
      "/admin",
      "/admin/settings",
      "/admin/smartlinks",
      "/admin/devices",
      "/admin/devices/" + "f".repeat(64),
      "/admin/records",
      "/admin/records/" + randomUUID(),
    ])
      expect((await guest.get(url)).url()).toContain("/admin/login");
    for (const url of [
      "/tools/ip-lookup",
      "/tools/dns-lookup",
      "/tools/subnet-calculator",
      "/tools/privacy-webrtc",
      "/api/tools/lookup",
    ])
      expect((await guest.get(url)).status()).toBe(404);
    for (const fmt of ["csv", "json"])
      expect((await guest.get("/api/admin/export?format=" + fmt)).status()).toBe(401);
    expect(
      (
        await guest.delete("/api/admin/devices/" + "a".repeat(64), {
          headers: same,
          data: { confirm: "a".repeat(64) },
        })
      ).status(),
    ).toBe(401);
    expect((await guest.post("/api/admin/logout", { headers: same })).status()).toBe(
      401,
    );
    expect(
      (await guest.delete("/api/admin/sessions", { headers: same })).status(),
    ).toBe(401);
    expect(
      (await guest.post("/api/admin/smartlinks", { headers: same, data: {} })).status(),
    ).toBe(401);
    expect(
      (
        await guest.delete("/api/admin/smartlinks/" + randomUUID(), { headers: same })
      ).status(),
    ).toBe(401);
    expect(
      (await guest.patch("/api/admin/settings", { headers: same, data: {} })).status(),
    ).toBe(401);
    const path = "/api/admin/records/" + randomUUID();
    expect((await guest.delete(path, { headers: same })).status()).toBe(401);
    expect(
      (
        await request.delete(path, { headers: { Origin: "https://other.example" } })
      ).status(),
    ).toBe(403);
    expect(
      (await guest.post("/api/collect", { headers: same, data: {} })).status(),
    ).toBe(403);
    expect(
      (
        await guest.post("/api/consent", {
          headers: { Origin: "https://other.example" },
          data: { decision: "accept" },
        })
      ).status(),
    ).toBe(403);
    expect((await guest.get("/api/maintenance/retention")).status()).toBe(401);
    const headers = (await guest.get("/admin/login")).headers();
    expect(headers["content-security-policy"]).toMatch(/nonce-/);
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["cache-control"]).toContain("no-store");
  } finally {
    await guest.dispose();
  }
});
test("opening-bound consent, concurrent retries, field evidence, filters, exports and per-link statistics", async ({
  request,
}) => {
  const link = await newLink(request),
    other = await newLink(request),
    db = sql();
  try {
    expect(other.slug).not.toBe(link.slug);
    const token = await opening(request, link.slug),
      grant = await accept(request, token);
    expect(
      (
        await request.post("/api/collect", {
          headers: { ...same, "X-Smartlink-Consent": token },
          data: {},
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.post("/api/collect", {
          headers: {
            ...same,
            "X-Smartlink-Consent": await accept(
              request,
              await opening(request, link.slug),
            ),
          },
          data: { link: other.id },
        })
      ).status(),
    ).toBe(400);
    const headers = {
      ...same,
      "X-Smartlink-Consent": grant,
      "user-agent":
        "Mozilla/5.0 (Linux; Android 13; SM-S918B Build/X; wv) AppleWebKit/537.36 Chrome/120.5.1.2 Mobile Safari/537.36 Instagram 20.4",
    };
    const data = {
      memory: 4,
      cores: 8,
      screenWidth: 800,
      screenHeight: 1200,
      viewportWidth: 780,
      viewportHeight: 700,
      touch: 5,
    };
    const retry = await Promise.all([
      request.post("/api/collect", { headers, data }),
      request.post("/api/collect", { headers, data }),
    ]);
    expect(retry.map((r) => r.status()).sort()).toEqual([200, 409]);
    const second = await accept(request, await opening(request, link.slug));
    expect(second).not.toBe(grant);
    expect(
      (
        await request.post("/api/collect", {
          headers: {
            ...same,
            "X-Smartlink-Consent": second,
            "user-agent": "Opaque Browser",
          },
          data: {},
        })
      ).status(),
    ).toBe(200);
    const day = new Date().toISOString().slice(0, 10),
      filter = new URLSearchParams({
        smartlink: link.id,
        q: "S918B",
        browser: "Chrome",
        version: "120.5.1.2",
        app: "Instagram",
        os: "Android",
        category: "Mobile",
        manufacturer: "Samsung",
        model: "SM-S918B",
        ram: "4",
        screen: "800 × 1200",
        from: day,
        to: day,
      });
    const rows = await (
      await request.get(`/api/admin/export?format=json&${filter}`)
    ).json();
    expect(rows).toHaveLength(1);
    const r = rows[0];
    expect(r.click_reference).toBe(token.split(".")[2]);
    expect(r.screen_height).toBe(1200);
    expect(r.viewport_height).toBe(700);
    expect(r.raw_user_agent).toBe(headers["user-agent"]);
    expect(r.availability.device_memory_estimate).toBe("Partially Available");
    const csv = await request.get(`/api/admin/export?format=csv&${filter}`);
    expect(await csv.text()).toContain(r.click_reference);
    expect(csv.headers()["content-disposition"]).toContain(".csv");
    expect((await request.get("/api/admin/export?ram=invalid")).status()).toBe(400);
    const count =
      await db`SELECT count(*)::int AS n,count(DISTINCT click_reference)::int AS refs FROM smartlink_clicks WHERE smartlink_id=${link.id}`;
    expect(count[0]).toEqual({ n: 2, refs: 2 });
    expect(
      await (
        await request.get(`/api/admin/export?format=json&smartlink=${other.id}`)
      ).json(),
    ).toEqual([]);
    const dashboard = await request.get("/admin");
    for (const label of [
      "Active links",
      "Approximate RAM",
      "In-app browser",
      "Manufacturer",
      "Screen resolution",
    ])
      expect(await dashboard.text()).toContain(label);
  } finally {
    for (const id of [link.id, other.id])
      await request.delete("/api/admin/smartlinks/" + id, {
        headers: same,
        data: { confirm: id },
      });
  }
});
test("notice changes, paused collection, expiry, scheduled deletion and archived proof invalidation", async ({
  request,
}) => {
  const link = await newLink(request),
    db = sql(),
    settings = "/api/admin/settings";
  let publicLinkId = "";
  const baseline = (
    await db`SELECT notice_extra,retention_days,collection_enabled FROM smartlink_settings`
  )[0];
  try {
    const old = await accept(request, await opening(request, link.slug));
    const write = () =>
      request.post("/api/collect", {
        headers: { ...same, "X-Smartlink-Consent": old },
        data: {},
      });
    expect((await write()).status()).toBe(200);
    expect(
      (
        await request.patch(settings, {
          headers: same,
          data: {
            notice_extra: "New notice",
            retention_days: 1,
            collection_enabled: false,
          },
        })
      ).status(),
    ).toBe(204);
    expect((await write()).status()).toBe(409);
    const redirect = await request.get(`/s/${link.slug}`, { maxRedirects: 0 });
    expect(redirect.status()).toBe(307);
    expect(redirect.headers().location).toBe(fallback);
    expect(
      (
        await db`SELECT extract(epoch FROM expires_at-clicked_at)::int AS seconds FROM smartlink_clicks WHERE smartlink_id=${link.id}`
      )[0].seconds,
    ).toBe(86400);
    const publicCreation = await request.post("/api/shortener", {
      headers: same,
      data: { destination_url: "https://destination.example/" },
    });
    expect(publicCreation.status()).toBe(201);
    const publicSlug = (await publicCreation.json()).slug;
    publicLinkId = (await db`SELECT id FROM smartlinks WHERE slug=${publicSlug}`)[0].id;
    const abuseReport = await request.post("/api/shortener/report", {
      headers: same,
      data: { slug: publicSlug, reason: "spam", details: "Retention fixture" },
    });
    expect(abuseReport.status()).toBe(201);
    await db`UPDATE smartlink_abuse_reports SET created_at=now()-interval '2 days',expires_at=now()-interval '1 day' WHERE smartlink_id=${publicLinkId}`;
    await db`UPDATE smartlink_clicks SET clicked_at=now()-interval '2 days',expires_at=now()-interval '1 day' WHERE smartlink_id=${link.id}`;
    expect(
      await (
        await request.get(`/api/admin/export?format=json&smartlink=${link.id}`)
      ).json(),
    ).toEqual([]);
    const cleanup = await request.get("/api/maintenance/retention", {
      headers: { Authorization: `Bearer ${process.env.SMARTLINK_TEST_CRON_SECRET}` },
    });
    expect(cleanup.status()).toBe(200);
    const deleted = (await cleanup.json()).deleted;
    expect(deleted.smartlink_clicks).toBeGreaterThanOrEqual(1);
    expect(deleted.smartlink_abuse_reports).toBeGreaterThanOrEqual(1);
    expect(
      (await db`SELECT id FROM smartlink_clicks WHERE smartlink_id=${link.id}`).length,
    ).toBe(0);
    expect(
      (
        await db`SELECT id FROM smartlink_abuse_reports WHERE smartlink_id=${publicLinkId}`
      ).length,
    ).toBe(0);
  } finally {
    await request.patch(settings, { headers: same, data: baseline });
    if (publicLinkId)
      await request.delete("/api/admin/smartlinks/" + publicLinkId, {
        headers: same,
        data: { confirm: publicLinkId },
      });
    await request.delete("/api/admin/smartlinks/" + link.id, {
      headers: same,
      data: { confirm: link.id },
    });
  }
});
test("export spans batches with sub-millisecond dates and neutralizes spreadsheet formulas", async ({
  request,
}) => {
  const link = await newLink(request),
    db = sql();
  try {
    await db`INSERT INTO smartlink_clicks(smartlink_id,click_reference,clicked_at,consent_status,consented_at,notice_revision,consent_notice,device_model,client_hints,detection_sources,detection_confidence,availability,expires_at)
      SELECT ${link.id}::uuid,gen_random_uuid(),date_trunc('second',now())+i*interval '1 microsecond','accepted',now(),1,'Fixture','=formula','{}','{}','{}','{}',now()+interval '1 day' FROM generate_series(1,257) i`;
    const data = await (
      await request.get(`/api/admin/export?smartlink=${link.id}&format=json`)
    ).json();
    expect(data).toHaveLength(257);
    expect(new Set(data.map((r: { id: string }) => r.id)).size).toBe(257);
    const csv = await (
      await request.get(`/api/admin/export?smartlink=${link.id}`)
    ).text();
    expect(csv.split("\r\n").length).toBe(259);
    expect(csv).toContain('"\'=formula"');
  } finally {
    await request.delete("/api/admin/smartlinks/" + link.id, {
      headers: same,
      data: { confirm: link.id },
    });
  }
});

test("failed write rolls back redemption and deletion survives a late retry", async ({
  request,
}) => {
  const link = await newLink(request),
    db = sql(),
    secret = await opening(request, link.slug),
    grant = await accept(request, secret);
  const marker = "test-rejected-write-" + randomUUID();
  // The disposable database rejects one fixture UA to exercise a real SQL failure.
  const constraint = "test_reject_" + randomUUID().replaceAll("-", "");
  try {
    await db.query(
      `ALTER TABLE smartlink_clicks ADD CONSTRAINT ${constraint} CHECK(raw_user_agent <> '${marker}') NOT VALID`,
    );
    const send = (ua: string, proof = grant) =>
      request.post("/api/collect", {
        headers: { ...same, "user-agent": ua, "X-Smartlink-Consent": proof },
        data: {},
      });
    expect((await send(marker)).status()).toBe(503);
    expect((await send("Fixture browser")).status()).toBe(200);
    const rows =
      await db`SELECT id FROM smartlink_clicks WHERE smartlink_id=${link.id}`;
    expect(rows).toHaveLength(1);
    const record = rows[0].id;
    expect(
      (
        await request.delete("/api/admin/records/" + record, { headers: same })
      ).status(),
    ).toBe(400);
    expect(
      (
        await request.delete("/api/admin/records/" + record, {
          headers: same,
          data: { confirm: record },
        })
      ).status(),
    ).toBe(204);
    expect((await send("Late retry")).status()).toBe(409);
    expect(
      (
        await request.post("/api/consent", {
          headers: same,
          data: { opening: secret, decision: "accept" },
        })
      ).status(),
    ).toBe(409);
    expect(
      await db`SELECT id FROM smartlink_clicks WHERE smartlink_id=${link.id}`,
    ).toHaveLength(0);
    expect(
      await db`SELECT id FROM admin_audit_events WHERE target_record_id=${record} AND action='record_deleted'`,
    ).toHaveLength(1);
  } finally {
    await db.query(
      `ALTER TABLE smartlink_clicks DROP CONSTRAINT IF EXISTS ${constraint}`,
    );
    await request.delete("/api/admin/smartlinks/" + link.id, {
      headers: same,
      data: { confirm: link.id },
    });
  }
});
test("session revocation, logout and database-backed login throttling", async ({
  request,
  playwright,
}) => {
  const guest = await playwright.request.newContext({
    baseURL: origin,
    storageState: { cookies: [], origins: [] },
  });
  const login = (password: string) =>
    guest.post("/api/admin/login", {
      headers: same,
      data: { email: "owner@example.test", password, website: "" },
    });
  try {
    const password = process.env.SMARTLINK_TEST_ADMIN_PASSWORD!;
    expect((await login(password)).status()).toBe(200);
    expect(
      (await request.delete("/api/admin/sessions", { headers: same })).status(),
    ).toBe(204);
    expect((await guest.get("/api/admin/export")).status()).toBe(401);
    expect((await login(password)).status()).toBe(200);
    expect((await guest.post("/api/admin/logout", { headers: same })).status()).toBe(
      200,
    );
    expect((await guest.get("/api/admin/export")).status()).toBe(401);
    expect((await login("wrong-test-password")).status()).toBe(401);
    let last = 0;
    for (let attempt = 0; attempt < 6 && last !== 429; attempt++)
      last = (await login("wrong-test-password")).status();
    expect(last).toBe(429);
  } finally {
    await guest.dispose();
  }
});
