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

test.describe("2.4.0 public homepage and QR compatibility", () => {
  test("homepage exposes request information and the public shortener", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Check your User-Agent and IP address" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your User-Agent", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your public IP address" })).toBeVisible();
    await expect(page.getByLabel("Destination URL")).toBeVisible();
    await expect(page.getByLabel("Custom short code (optional)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Shorten URL" })).toBeVisible();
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
