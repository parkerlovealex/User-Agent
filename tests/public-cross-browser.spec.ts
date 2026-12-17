import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import {
  authenticateAdmin,
  expect,
  expectApiStatus,
  same,
  test,
} from "./helpers";

const sql = () => neon(process.env.SMARTLINK_TEST_DATABASE_URL!);

test.beforeEach(async ({ request, baseURL }) => {
  await authenticateAdmin(request, baseURL ?? undefined);
});

test.describe("2.7.0 universal links and public homepage compatibility", () => {
  test("homepage keeps request values and a clean public shortener", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Your User-Agent", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your public IP address" })).toBeVisible();
    await expect(page.getByLabel("Destination URL")).toBeVisible();
    await expect(page.getByLabel("Custom short code (optional)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Shorten URL" })).toBeVisible();
    await expect(
      page.locator(".public-footer").getByRole("link", { name: "Privacy Policy" }),
    ).toBeVisible();
    await expect(
      page.getByText("Trusted platform metadata", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByText("Request information", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByText("A short notice appears before a public link opens.", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByText("By creating a link, you agree to our", { exact: false }),
    ).toHaveCount(0);
    await expect(
      page.getByText(
        "Use 4–7 letters or numbers. Reserved paths cannot be used. Leave blank for a secure four-character code. Letter case does not affect uniqueness.",
        { exact: false },
      ),
    ).toHaveCount(0);
    await expect(
      page.getByText(
        "Shorten a public HTTP or HTTPS URL. No account, email address or password is required.",
        { exact: false },
      ),
    ).toHaveCount(0);
    await expect(
      page.getByText("Check your User-Agent and IP address", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByText(
        "See the request details supplied by your browser and create short URLs without signing in.",
        { exact: false },
      ),
    ).toHaveCount(0);
  });


  test("Link Generator is above the shortener and transfers a generated link", async ({ page }) => {
    await page.goto("/");
    const generator = page.getByRole("heading", { name: "Generate an app or web link" });
    const shortener = page.getByRole("heading", { name: "URL Shortener" });
    await expect(generator).toBeVisible();
    await expect(shortener).toBeVisible();
    const generatorTop = await generator.evaluate((element) => element.getBoundingClientRect().top);
    const shortenerTop = await shortener.evaluate((element) => element.getBoundingClientRect().top);
    expect(generatorTop).toBeLessThan(shortenerTop);

    await page.getByRole("button", { name: "Telegram profile" }).click();
    await page.getByLabel("Username").fill("telegram");
    await expect(page.getByLabel("Link preview")).toHaveValue("https://t.me/telegram");
    await page.getByRole("button", { name: "Use link" }).click();
    await expect(page.getByLabel("Destination URL")).toHaveValue("https://t.me/telegram");
  });

  test("all seeded templates are public and Telegram plus HTTPS custom aliases create successfully", async ({ page }) => {
    const createdSlugs: string[] = [];
    try {
      const catalogueResponse = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/link-templates" &&
          response.request().method() === "GET",
      );
      await page.goto("/");
      const catalogue = await catalogueResponse;
      expect(catalogue.status()).toBe(200);
      const catalogueBody = (await catalogue.json()) as { enabledTemplateIds: string[] };
      expect(catalogueBody.enabledTemplateIds).toHaveLength(16);
      expect(catalogueBody.enabledTemplateIds).toContain("telegram-native");
      expect(catalogueBody.enabledTemplateIds).toContain("website");

      await page.getByRole("searchbox", { name: "Search applications or link types" }).fill("Telegram");
      await expect(page.getByRole("button", { name: "Telegram profile" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Telegram app" })).toBeVisible();
      await page.getByRole("button", { name: "Telegram app" }).click();
      await page.getByLabel("Username").fill("telegram");
      await expect(page.getByLabel("Link preview")).toHaveValue("tg://resolve?domain=telegram");
      await page.getByRole("button", { name: "Use link" }).click();
      await expect(page.getByLabel("Destination URL")).toHaveValue("tg://resolve?domain=telegram");

      const telegramAlias = `T${randomUUID().replaceAll("-", "").slice(0, 6)}`;
      await page.getByLabel("Custom short code (optional)").fill(telegramAlias);
      await expect(page.locator(".availability")).toHaveText("Available");
      const telegramResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/shortener") &&
          response.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Shorten URL" }).click();
      const telegramResponse = await telegramResponsePromise;
      expect(telegramResponse.status()).toBe(201);
      const telegramCreated = (await telegramResponse.json()) as {
        slug: string;
        destinationType: string;
        templateId: string;
      };
      createdSlugs.push(telegramCreated.slug);
      expect(telegramCreated).toMatchObject({
        destinationType: "custom_uri",
        templateId: "telegram-native",
      });

      const websiteAlias = `W${randomUUID().replaceAll("-", "").slice(0, 6)}`;
      const websiteAvailability = await page.evaluate(async (alias) => {
        const response = await fetch(`/api/shortener/availability?slug=${encodeURIComponent(alias)}`);
        return { status: response.status, body: await response.json() };
      }, websiteAlias);
      expect(websiteAvailability).toMatchObject({
        status: 200,
        body: { available: true, valid: true },
      });
      const websiteCreated = await page.evaluate(async (alias) => {
        const response = await fetch("/api/shortener", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            destination_url: "https://example.com",
            alias,
            template_id: "website",
          }),
        });
        return { status: response.status, body: await response.json() };
      }, websiteAlias);
      expect(websiteCreated.status).toBe(201);
      expect(websiteCreated.body).toMatchObject({
        slug: websiteAlias,
        destinationType: "web",
        templateId: "website",
      });
      createdSlugs.push(websiteAlias);
    } finally {
      for (const slug of createdSlugs) {
        await sql()`DELETE FROM smartlinks WHERE slug=${slug}`;
      }
    }
  });

  test("external URI short links show the app and destination, then auto-launch with a fallback", async ({
    page,
  }) => {
    let slug: string | null = null;
    try {
      await page.goto("/");
      const response = await page.evaluate(async () => {
        const result = await fetch("/api/shortener", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            destination_url: "mailto:person@example.com?subject=Hello",
            fallback_url: "https://fallback.example/",
          }),
        });
        return { status: result.status, body: await result.json() };
      });
      expect(response.status).toBe(201);
      expect(response.body.destinationType).toBe("system_uri");
      expect(response.body.requiresUserGesture).toBe(true);
      expect(response.body.autoLaunchAfterNotice).toBe(true);
      slug = response.body.slug as string;

      await page.goto(response.body.shortUrl as string);
      await expect(page.getByRole("status")).toContainText(/Opening Default email app in [123] seconds/);
      await expect(page.getByText("Default email app", { exact: true })).toBeVisible();
      await expect(
        page.getByText("mailto:person@example.com?subject=Hello", { exact: true }),
      ).toBeVisible();
      await expect.poll(() => new URL(page.url()).pathname, { timeout: 15000 }).toBe(
        `/open-app/${slug}`,
      );
      await expect(
        page.getByRole("heading", { name: "Opening Default email app" }),
      ).toBeVisible();
      await expect(page.getByText("Default email app", { exact: true })).toBeVisible();
      await expect(
        page.getByText("mailto:person@example.com?subject=Hello", { exact: true }),
      ).toBeVisible();
      await expect(
        page.locator('[data-auto-launch-attempted="true"]'),
      ).toBeVisible({ timeout: 5000 });
      await expect(
        page.getByRole("button", { name: "Try opening Default email app again" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Open website fallback" }),
      ).toHaveAttribute("href", "https://fallback.example/");
      const landingUrl = page.url();
      expect(new URL(landingUrl).pathname).toBe(`/open-app/${slug}`);
      await page.goto(landingUrl);
      await expect.poll(() => new URL(page.url()).pathname).toBe(`/${slug}`);
    } finally {
      if (slug) {
        await sql()`DELETE FROM smartlinks WHERE slug=${slug}`;
      }
    }
  });

  test("allowlisted HTTPS app links are stored as app-launch templates", async ({ page }) => {
    let slug: string | null = null;
    try {
      await page.goto("/");
      const response = await page.evaluate(async () => {
        const result = await fetch("/api/shortener", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ destination_url: "https://t.me/telegram" }),
        });
        return { status: result.status, body: await result.json() };
      });
      expect(response.status).toBe(201);
      expect(response.body.destinationType).toBe("web");
      expect(response.body.autoLaunchAfterNotice).toBe(true);
      expect(response.body.templateId).toBe("telegram-profile");
      slug = response.body.slug as string;
      const rows = await sql()`
        SELECT template_id,external_fallback_url,fallback_url
        FROM smartlinks
        WHERE slug=${slug}
      `;
      expect(rows[0].template_id).toBe("telegram-profile");
      expect(rows[0].fallback_url).toMatch(/^https?:\/\//);
    } finally {
      if (slug) await sql()`DELETE FROM smartlinks WHERE slug=${slug}`;
    }
  });

  test("public shortener renders a scannable QR and its QR-marked link keeps the opening notice", async ({
    page,
    request,
  }) => {
    const destinationUrl = `https://destination.example/public-qr-${randomUUID()}?choice=ok`;
    let smartlinkId: string | null = null;
    let createdSlug: string | null = null;

    // Keep the informed opening notice visible during this compatibility test.
    await page.addInitScript(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => true,
      });
    });

    try {
      await page.goto("/");
      await page.getByLabel("Destination URL").fill(destinationUrl);
      await page.getByRole("button", { name: "Shorten URL" }).click();
      await expect(page.getByRole("heading", { name: "Your short URL is ready" })).toBeVisible();

      const shortUrl = (await page.locator(".short-url-result").innerText()).trim();
      const plainShortUrl = new URL(shortUrl);
      const parsedShortUrl = new URL(shortUrl);
      const slug = parsedShortUrl.pathname.slice(1);
      createdSlug = slug;
      expect(slug).toMatch(/^[A-Za-z0-9_-]{4,32}$/);

      const qr = page.getByRole("region", { name: "Dynamic QR code" });
      await expect(qr).toBeVisible();
      const image = qr.getByRole("img", { name: /QR code for .*qr=1/ });
      await expect(image).toBeVisible();
      await expect(image).toHaveAttribute("alt", /^QR code for https:\/\//);
      await expect.poll(
        () => image.evaluate((element) => (element as HTMLImageElement).naturalWidth),
        { timeout: 10000 },
      ).toBeGreaterThan(0);
      for (const format of ["PNG", "SVG", "JPG", "PDF"]) {
        await expect(qr.getByRole("button", { name: format })).toBeVisible();
      }

      const db = sql();
      const rows = (await db`
        SELECT id,source,name,status FROM smartlinks WHERE slug=${slug}
      `) as Array<{ id: string; source: string; name: string; status: string }>;
      expect(rows).toHaveLength(1);
      expect(rows[0].source).toBe("public_shortener");
      smartlinkId = rows[0].id;

      const qrEvent = await request.post("/api/qr/events", {
        headers: same,
        data: { slug, format: "svg" },
      });
      await expectApiStatus(qrEvent, 200, "Record public QR export");
      const events = await db`
        SELECT event_type,format FROM smartlink_qr_events
        WHERE smartlink_id=${smartlinkId} ORDER BY id DESC LIMIT 1
      `;
      expect(events[0]).toEqual({ event_type: "downloaded", format: "svg" });

      parsedShortUrl.searchParams.set("qr", "1");
      await page.goto(parsedShortUrl.href);
      await expect(page.getByRole("heading", { name: "Opening your link" })).toBeVisible();
      await expect(page.getByText("destination.example", { exact: true })).toBeVisible();
      await expect(
        page.getByText("Cancel or close this page before the countdown ends to avoid sharing."),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Privacy Policy" })).toBeVisible();

      const disabledUpdate = await request.patch(
        `/api/admin/smartlinks/${smartlinkId}`,
        {
          headers: same,
          data: {
            name: rows[0].name,
            destination_url: destinationUrl,
            status: "inactive",
          },
        },
      );
      await expectApiStatus(disabledUpdate, 204, "Disable public short URL");
      const disabledState = (await db`
        SELECT status FROM smartlinks WHERE id=${smartlinkId}::uuid
      `)[0] as { status: string } | undefined;
      expect(disabledState?.status).toBe("inactive");

      const disabledPage = await page.goto(plainShortUrl.href);
      expect(disabledPage?.status()).toBe(404);
      const disabledQrPage = await page.goto(`${plainShortUrl.href}?qr=1`);
      expect(disabledQrPage?.status()).toBe(404);
      const disabledLegacyPage = await page.goto(
        new URL(`/s/${slug}`, plainShortUrl).href,
      );
      expect(disabledLegacyPage?.status()).toBe(404);
    } finally {
      if (!smartlinkId && createdSlug) {
        const rows = await sql()`SELECT id FROM smartlinks WHERE slug=${createdSlug}`;
        smartlinkId = rows[0]?.id ?? null;
      }
      if (smartlinkId) {
        await request.delete(`/api/admin/smartlinks/${smartlinkId}`, {
          headers: same,
          data: { confirm: smartlinkId },
        });
      }
    }
  });
});
