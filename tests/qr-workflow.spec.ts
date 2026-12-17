import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import {
  authenticateAdmin,
  expect,
  expectApiStatus,
  newLink,
  openingPattern,
  same,
  test,
} from "./helpers";

const sql = () => neon(process.env.SMARTLINK_TEST_DATABASE_URL!);

test.beforeEach(async ({ request, baseURL }) => {
  await authenticateAdmin(request, baseURL ?? undefined);
});

test.describe("2.4.0 Stage B — QR Studio workflow", () => {
  test("new Smartlinks receive dynamic QR metadata and a creation event", async ({
    request,
  }) => {
    const link = await newLink(request);
    const db = sql();
    try {
      const rows = (await db`
        SELECT s.slug,q.design,e.event_type
        FROM smartlinks s
        JOIN smartlink_qr_designs q ON q.smartlink_id=s.id
        JOIN smartlink_qr_events e ON e.smartlink_id=s.id AND e.event_type='created'
        WHERE s.id=${link.id}
      `) as Array<{
        slug: string;
        design: Record<string, unknown>;
        event_type: string;
      }>;
      expect(rows).toHaveLength(1);
      expect(rows[0].slug).toBe(link.slug);
      expect(rows[0].design.level).toBe("M");
      expect(rows[0].event_type).toBe("created");
    } finally {
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });

  test("QR design customization persists and export events are recorded", async ({
    request,
  }) => {
    const link = await newLink(request);
    const db = sql();
    try {
      const design = {
        template: "business",
        foreground: "#102a43",
        background: "#ffffff",
        cornerColor: "#102a43",
        dot: "square",
        cornerPattern: "rounded",
        quietZone: 5,
        level: "H",
        logoScale: 0.08,
      };
      const saved = await request.post("/api/admin/qr/design", {
        headers: same,
        data: { linkId: link.id, design },
      });
      await expectApiStatus(saved, 200, "Save QR design");

      const stored = (
        await db`
        SELECT design FROM smartlink_qr_designs WHERE smartlink_id=${link.id}
      `
      )[0] as { design: Record<string, unknown> };
      expect(stored.design).toMatchObject({
        template: "business",
        level: "H",
        quietZone: 5,
        logoScale: 0.08,
      });

      const invalid = await request.post("/api/admin/qr/design", {
        headers: same,
        data: {
          linkId: link.id,
          design: { ...design, foreground: "#eeeeee", background: "#ffffff" },
        },
      });
      await expectApiStatus(invalid, 400, "Reject invalid QR contrast");

      const event = await request.post("/api/admin/qr/events", {
        headers: same,
        data: { linkId: link.id, format: "pdf" },
      });
      await expectApiStatus(event, 200, "Record admin QR export");
      const events = (await db`
        SELECT event_type,format FROM smartlink_qr_events
        WHERE smartlink_id=${link.id} ORDER BY id DESC LIMIT 1
      `) as Array<{ event_type: string; format: string }>;
      expect(events[0]).toEqual({ event_type: "downloaded", format: "pdf" });
    } finally {
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });

  test("public short URLs automatically create QR metadata for the stable short URL", async ({
    request,
  }) => {
    const response = await request.post("/api/shortener", {
      headers: same,
      data: {
        destination_url: `https://qr-public-${randomUUID().slice(0, 8)}.example/path`,
      },
    });
    await expectApiStatus(response, 201, "Create public short URL for QR");
    const created = (await response.json()) as { slug: string; shortUrl: string };
    expect(created.shortUrl).toContain(`/${created.slug}`);

    const db = sql();
    const rows = (await db`
      SELECT s.destination_url,q.smartlink_id,e.event_type
      FROM smartlinks s
      JOIN smartlink_qr_designs q ON q.smartlink_id=s.id
      JOIN smartlink_qr_events e ON e.smartlink_id=s.id AND e.event_type='created'
      WHERE s.slug=${created.slug}
    `) as Array<{
      destination_url: string;
      smartlink_id: string;
      event_type: string;
    }>;
    expect(rows).toHaveLength(1);
    expect(rows[0].destination_url).toContain("qr-public-");
    expect(rows[0].event_type).toBe("created");
    await request.delete(`/api/admin/smartlinks/${rows[0].smartlink_id}`, {
      headers: same,
      data: { confirm: rows[0].smartlink_id },
    });
  });

  test("QR-only expiry does not disable the underlying short URL", async ({
    request,
  }) => {
    const link = await newLink(request);
    try {
      const design = {
        template: "classic",
        foreground: "#111827",
        background: "#ffffff",
        cornerColor: "#111827",
        dot: "square",
        cornerPattern: "square",
        quietZone: 4,
        level: "M",
        logoScale: 0,
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
      };
      const saved = await request.post("/api/admin/qr/design", {
        headers: same,
        data: { linkId: link.id, design },
      });
      await expectApiStatus(saved, 200, "Save QR design");

      const qrVisit = await request.get(`/s/${link.slug}?qr=1`);
      expect(qrVisit.status()).toBe(200);
      expect(await qrVisit.text()).toContain("QR code expired");

      const directVisit = await request.get(`/s/${link.slug}`);
      expect(directVisit.status()).toBe(200);
      expect(await directVisit.text()).toContain(
        "The three-second countdown automatically opens",
      );
      expect(await directVisit.text()).toContain("Open in browser");
    } finally {
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });

  test("QR marker records completed attribution only after an explicit open choice", async ({
    browser,
    baseURL,
    request,
  }) => {
    const link = await newLink(request);
    const db = sql();
    const context = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    });
    try {
      await context.route("https://destination.example/**", async (route) => {
        await route.fulfill({ status: 200, body: "destination reached" });
      });
      const page = await context.newPage();
      await page.goto(`/s/${link.slug}?qr=1`);
      await expect(page).toHaveURL("https://destination.example/finished?choice=ok");
      const beforeChoice = await db`
        SELECT count(*)::int AS count FROM smartlink_qr_events
        WHERE smartlink_id=${link.id} AND event_type='completed_visit'
      `;
      expect(Number(beforeChoice[0].count)).toBe(0);
      await page.goto(`/s/${link.slug}?qr=1`);
      await page.getByRole("link", { name: "Open in browser" }).click();
      await expect(page).toHaveURL("https://destination.example/finished?choice=ok");
      const afterChoice = await db`
        SELECT count(*)::int AS count FROM smartlink_qr_events
        WHERE smartlink_id=${link.id} AND event_type='completed_visit'
      `;
      expect(Number(afterChoice[0].count)).toBe(1);
    } finally {
      await context.close();
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });

  test("cancelling a QR-marked notice does not record a completed QR visit", async ({
    request,
  }) => {
    const link = await newLink(request);
    const db = sql();
    try {
      const page = await request.get(`/s/${link.slug}?qr=1`);
      const html = await page.text();
      const token = openingPattern.exec(html)?.[0];
      expect(token).toBeTruthy();

      const cancelled = await request.post("/api/consent", {
        headers: same,
        data: { opening: token, decision: "decline" },
      });
      await expectApiStatus(cancelled, 200, "Cancel QR-marked notice");
      const events = await db`
        SELECT count(*)::int AS count FROM smartlink_qr_events
        WHERE smartlink_id=${link.id} AND event_type='completed_visit'
      `;
      expect(Number(events[0].count)).toBe(0);
    } finally {
      await request.delete(`/api/admin/smartlinks/${link.id}`, {
        headers: same,
        data: { confirm: link.id },
      });
    }
  });

  test("public shortener QR downloads are recorded by the public event endpoint", async ({
    request,
  }) => {
    const created = await request.post("/api/shortener", {
      headers: same,
      data: {
        destination_url: `https://qr-download-${randomUUID().slice(0, 8)}.example/path`,
      },
    });
    await expectApiStatus(created, 201, "Create short URL for public QR event");
    const body = (await created.json()) as { slug: string };
    const db = sql();
    try {
      const download = await request.post("/api/qr/events", {
        headers: same,
        data: { slug: body.slug, format: "png" },
      });
      await expectApiStatus(download, 200, "Record public QR download");

      const events = await db`
        SELECT event_type,format
        FROM smartlink_qr_events e
        JOIN smartlinks s ON s.id=e.smartlink_id
        WHERE s.slug=${body.slug}
        ORDER BY e.id DESC LIMIT 1
      `;
      expect(events[0]).toEqual({ event_type: "downloaded", format: "png" });

      const invalid = await request.post("/api/qr/events", {
        headers: same,
        data: { slug: body.slug, format: "exe" },
      });
      await expectApiStatus(invalid, 400, "Reject invalid QR contrast");
    } finally {
      const rows = await db`SELECT id FROM smartlinks WHERE slug=${body.slug}`;
      if (rows[0]?.id) {
        await request.delete(`/api/admin/smartlinks/${rows[0].id}`, {
          headers: same,
          data: { confirm: rows[0].id },
        });
      }
    }
  });
});
