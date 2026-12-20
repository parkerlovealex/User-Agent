import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { authenticateAdmin, expect, expectApiStatus, same, test } from "./helpers";

const sql = () => neon(process.env.SMARTLINK_TEST_DATABASE_URL!);

test.beforeEach(async ({ request, baseURL }) => {
  await authenticateAdmin(request, baseURL ?? undefined);
});

test.describe("2.8.0 popular-app universal links and public homepage compatibility", () => {
  test("homepage keeps request values and a clean public shortener", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Your User-Agent", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Your public IP address" }),
    ).toBeVisible();
    await expect(page.getByLabel("Generate Website URL", { exact: true })).toHaveCount(
      1,
    );
    await expect(
      page.getByLabel("Generate Website URL", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByLabel("URL Shortener Destination URL", { exact: true }),
    ).toHaveCount(1);
    await expect(
      page.getByLabel("URL Shortener Destination URL", { exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("Custom short code (optional)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Shorten URL" })).toBeVisible();
    await expect(page.locator(".availability")).toHaveCount(0);
    await expect(
      page.getByText("Choose an app · build its link", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByText("Documented format · not device-tested", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.locator(".public-footer").getByRole("link", { name: "Privacy Policy" }),
    ).toBeVisible();
    await expect(
      page.getByText("Trusted platform metadata", { exact: true }),
    ).toHaveCount(0);
    await expect(page.getByText("Request information", { exact: true })).toHaveCount(0);
    await expect(
      page.getByText("A short notice appears before a public link opens.", {
        exact: true,
      }),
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

  test("public shortener shows a clear error when creation is rate-limited", async ({
    page,
  }, testInfo) => {
    await page.goto("/");
    const form = page.locator(".shortener-form");
    await expect(form).toHaveAttribute("data-hydrated", "true");
    await page
      .getByLabel("URL Shortener Destination URL", { exact: true })
      .fill(`https://destination.example/rate-limit-${randomUUID()}`);

    await page.route("**/api/shortener", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          error: "Creation limit reached. Please try again later.",
        }),
      });
    });

    const createResponsePromise = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/shortener") &&
        response.request().method() === "POST",
      { timeout: 20000 },
    );
    const submit = page.getByRole("button", { name: "Shorten URL" });
    await expect(submit).toBeEnabled();
    await submit.scrollIntoViewIfNeeded();
    if (testInfo.project.use.hasTouch) await submit.tap();
    else await submit.click();

    const response = await createResponsePromise;
    const responseBody = await response.text();
    expect(
      response.status(),
      `Expected a visible 429 test response; received HTTP ${response.status()}; body=${responseBody}`,
    ).toBe(429);
    expect(JSON.parse(responseBody)).toEqual({
      error: "Creation limit reached. Please try again later.",
    });
    const shortenerError = page
      .getByRole("region", { name: "URL Shortener", exact: true })
      .getByRole("alert", { name: "URL shortener error", exact: true });
    await expect(shortenerError).toHaveText(
      "Creation limit reached. Please try again later.",
    );
    await expect(
      page.getByRole("heading", { name: "Your short URL is ready" }),
    ).toHaveCount(0);
  });

  test("2.8.1 compact app-drawer tiles keep category rows horizontally scrollable", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "All", exact: true }).click();
    const categories = page.locator(".link-category-list");
    const categorySections = page.locator(".link-template-category-section");
    const apps = page.locator(".link-template-grid");
    await expect(categories).toBeVisible();
    // The all-category view has one grid for each populated category (nine total).
    // Inspect every grid rather than treating the collection as one element.
    await expect(categorySections).toHaveCount(9);
    await expect(apps).toHaveCount(9);
    await expect(page.getByRole("button", { name: "Instagram profile" })).toBeVisible();
    const categoryStyle = await categories.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        "flex-wrap": style.getPropertyValue("flex-wrap"),
        "overflow-x": style.getPropertyValue("overflow-x"),
      };
    });
    const appStyles = await apps.evaluateAll((elements) =>
      elements.map((element) => {
        const style = getComputedStyle(element);
        const gridRect = element.getBoundingClientRect();
        const tileRects = Array.from(element.children, (tile) =>
          tile.getBoundingClientRect(),
        );
        const tileTops = tileRects.map((rect) => rect.top);
        const firstTileTop = tileTops[0] ?? Number.NaN;
        const maxTileHeight = Math.max(0, ...tileRects.map((rect) => rect.height));
        const paddingTop =
          Number.parseFloat(style.getPropertyValue("padding-top")) || 0;
        const paddingBottom =
          Number.parseFloat(style.getPropertyValue("padding-bottom")) || 0;
        const columnGap = Number.parseFloat(style.getPropertyValue("column-gap")) || 0;
        const contentWidth =
          tileRects.reduce((total, rect) => total + rect.width, 0) +
          columnGap * Math.max(0, tileRects.length - 1);
        const contentOverflows = contentWidth > element.clientWidth + 1;
        return {
          accessibleName: element.getAttribute("aria-label"),
          visible: element.getClientRects().length > 0,
          display: style.getPropertyValue("display"),
          "flex-wrap": style.getPropertyValue("flex-wrap"),
          "overflow-x": style.getPropertyValue("overflow-x"),
          tileCount: tileRects.length,
          tilesShareOneRow:
            tileRects.length > 0 &&
            tileTops.every((top) => Math.abs(top - firstTileTop) <= 1.5),
          singleLineHeight:
            tileRects.length > 0 &&
            gridRect.height <= maxTileHeight + paddingTop + paddingBottom + 2,
          scrollWidth: element.scrollWidth,
          clientWidth: element.clientWidth,
          contentOverflows,
          scrollRangeMatchesContent:
            element.scrollWidth >= element.clientWidth &&
            (!contentOverflows || element.scrollWidth > element.clientWidth),
        };
      }),
    );
    expect(categoryStyle["flex-wrap"], "category filter computed flex-wrap").toBe(
      "nowrap",
    );
    expect(categoryStyle["overflow-x"], "category filter computed overflow-x").toBe(
      "auto",
    );
    expect(appStyles).toHaveLength(9);
    for (const style of appStyles) {
      const categoryName = style.accessibleName ?? "unnamed category";
      expect(style.visible, `${categoryName} grid is visible`).toBe(true);
      expect(style.display, `${categoryName} grid display`).toBe("flex");
      expect(style["flex-wrap"], `${categoryName} computed flex-wrap`).toBe("nowrap");
      expect(style["overflow-x"], `${categoryName} computed overflow-x`).toBe("auto");
      expect(style.tileCount, `${categoryName} has app tiles`).toBeGreaterThan(0);
      expect(
        style.tilesShareOneRow,
        `${categoryName} tiles share one geometric row`,
      ).toBe(true);
      expect(
        style.singleLineHeight,
        `${categoryName} grid has one row of tile height`,
      ).toBe(true);
      expect(
        style.scrollWidth,
        `${categoryName} scroll width is at least its client width`,
      ).toBeGreaterThanOrEqual(style.clientWidth);
      expect(
        style.scrollRangeMatchesContent,
        `${categoryName} horizontal scroll range covers overflowing tile content`,
      ).toBe(true);
    }
    expect(appStyles.map((style) => style.accessibleName)).toEqual([
      "Browser app links",
      "Email app links",
      "Social app links",
      "Messaging app links",
      "Phone app links",
      "Maps app links",
      "Media app links",
      "Productivity app links",
      "Stores app links",
    ]);
    expect(new Set(appStyles.map((style) => style.accessibleName)).size).toBe(9);

    const tileMetrics = await page.locator(".link-template-card").evaluateAll((tiles) =>
      tiles.map((tile) => {
        const rect = tile.getBoundingClientRect();
        const icon = tile.querySelector(".link-template-icon");
        const label = tile.querySelector(".link-template-name");
        const iconStyle = icon ? getComputedStyle(icon) : null;
        const labelStyle = label ? getComputedStyle(label) : null;
        return {
          width: rect.width,
          height: rect.height,
          iconWidth: iconStyle?.width ?? "",
          iconHeight: iconStyle?.height ?? "",
          labelOverflow: labelStyle?.getPropertyValue("text-overflow") ?? "",
          labelWhiteSpace: labelStyle?.getPropertyValue("white-space") ?? "",
          statusCount: tile.querySelectorAll(".link-template-status").length,
          accessibleName: tile.getAttribute("aria-label"),
          title: tile.getAttribute("title"),
        };
      }),
    );
    expect(tileMetrics).toHaveLength(52);
    for (const tile of tileMetrics) {
      expect(tile.width, `${tile.accessibleName} tile width`).toBe(96);
      expect(tile.height, `${tile.accessibleName} tile height`).toBe(96);
      expect(tile.iconWidth, `${tile.accessibleName} icon width`).toBe("48px");
      expect(tile.iconHeight, `${tile.accessibleName} icon height`).toBe("48px");
      expect(tile.labelOverflow, `${tile.accessibleName} label truncation`).toBe(
        "ellipsis",
      );
      expect(
        tile.labelWhiteSpace,
        `${tile.accessibleName} label stays on one line`,
      ).toBe("nowrap");
      expect(
        tile.statusCount,
        `${tile.accessibleName} has no status under the tile`,
      ).toBe(0);
      expect(tile.accessibleName, "full template name remains accessible").toBeTruthy();
      expect(tile.title, "full template name remains available as a title").toBe(
        tile.accessibleName,
      );
    }

    const androidBrowser = page.getByRole("button", {
      name: "Android browser",
      exact: true,
    });
    await androidBrowser.scrollIntoViewIfNeeded();
    // Step 2 scrolls into view on phones. Compare page coordinates, not the viewport.
    const tileBox = () =>
      androidBrowser.evaluate((tile) => {
        const rect = tile.getBoundingClientRect();
        return {
          x: rect.left + window.scrollX,
          y: rect.top + window.scrollY,
          width: rect.width,
          height: rect.height,
        };
      });
    const beforeSelection = await tileBox();
    await androidBrowser.click();
    await expect(androidBrowser).toHaveAttribute("aria-pressed", "true");
    expect(await tileBox()).toEqual(beforeSelection);
    await expect(page.locator("#generator-details")).toBeInViewport();
    await expect(
      page.locator(".link-generator-selected .link-template-evidence"),
    ).toContainText(/fallback/i);
    await expect(
      page
        .getByRole("button", { name: "Instagram profile" })
        .locator(".link-template-icon svg"),
    ).toHaveCount(1);
    await expect(
      page
        .getByRole("button", { name: "Snapchat profile" })
        .locator(".link-template-icon svg"),
    ).toHaveCount(1);
  });

  test("Generator quick picks, categories, details and preview actions", async ({
    page,
  }) => {
    await page.goto("/");
    const panel = page.locator(".link-generator-panel");
    const quick = panel.locator(".link-quick-picks .link-template-card");
    await expect(quick).toHaveCount(12);
    await expect(panel.locator(".link-step")).toHaveText([
      "1 Choose app",
      "2 Enter details",
      "3 Copy / Test / Use",
    ]);
    const grid = await quick.evaluateAll((tiles) => {
      const bounds = tiles.map((tile) => tile.getBoundingClientRect());
      return {
        columns: new Set(bounds.map((box) => box.left)).size,
        rows: new Set(bounds.map((box) => box.top)).size,
        clipped: tiles.some((tile) => {
          const name = tile.querySelector(".link-template-name")!;
          return name.scrollWidth > name.clientWidth;
        }),
      };
    });
    expect(grid.columns * grid.rows).toBe(12);
    expect(grid.clipped).toBe(false);
    const preview = panel.getByLabel("Link preview");
    const copy = panel.getByRole("button", { name: "Copy", exact: true });
    const testLink = panel.getByRole("button", { name: "Test", exact: true });
    await expect(copy).toBeDisabled();
    await expect(testLink).toBeDisabled();
    await expect(panel.getByRole("button", { name: "Use link" })).toBeDisabled();

    await panel.getByRole("button", { name: "Instagram profile" }).click();
    await panel.getByRole("button", { name: "Reel", exact: true }).click();
    await panel.locator("#generator-shortcode").fill("C0abc123XYZ");
    await expect(preview).toHaveValue(/instagram\.com\/reel\/C0abc123XYZ/);
    await panel.getByRole("button", { name: "Change app" }).click();
    await expect(panel.locator("#generator-choose")).toBeInViewport();
    await panel.getByLabel("Filter by category").selectOption("messaging");
    await expect(panel.locator(".link-template-category-heading h4")).toHaveText(
      "Messaging",
    );
    await panel.getByRole("searchbox").fill("no-matching-apps");
    await expect(panel.getByText("No matching apps.")).toBeVisible();
    await panel.getByRole("button", { name: "Clear search" }).click();
    await panel.getByRole("button", { name: "WhatsApp", exact: true }).click();
    await expect(panel.locator("#generator-message")).toHaveCount(0);
    await panel.locator("#generator-action").selectOption("Prefill message");
    await panel.locator("#generator-phone").fill("8801700000000");
    await panel.locator("#generator-message").fill("Hello");
    await expect(preview).toHaveValue("https://wa.me/8801700000000?text=Hello");

    await panel.getByRole("button", { name: "Quick picks" }).click();
    await panel.getByRole("button", { name: "Website", exact: true }).click();
    const url = "https://example.com/preview";
    await panel.locator("#generator-url").fill(url);
    await expect(preview).toHaveValue(url);
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            document.body.dataset.copied = text;
          },
        },
      });
    });
    await copy.click();
    await expect(page.locator("body")).toHaveAttribute("data-copied", url);
    await expect(panel.getByRole("status")).toHaveText("Link copied.");
    await page.route(url, (route) => route.fulfill({ body: "Test destination" }));
    await testLink.click();
    await expect(page).toHaveURL(url);
  });

  test("Link Generator is below the shortener and transfers a generated link", async ({
    page,
  }) => {
    await page.goto("/");
    const generator = page.getByRole("heading", {
      name: "Generate an app or web link",
    });
    const shortener = page.getByRole("heading", { name: "URL Shortener" });
    await expect(generator).toBeVisible();
    await expect(shortener).toBeVisible();
    const generatorTop = await generator.evaluate(
      (element) => element.getBoundingClientRect().top,
    );
    const shortenerTop = await shortener.evaluate(
      (element) => element.getBoundingClientRect().top,
    );
    expect(generatorTop).toBeGreaterThan(shortenerTop);

    await page.getByRole("button", { name: "Telegram profile" }).click();
    await page.getByLabel("Username").fill("telegram");
    await expect(page.getByLabel("Link preview")).toHaveValue("https://t.me/telegram");
    await page.getByRole("button", { name: "Use link" }).click();
    const destination = page.getByLabel("URL Shortener Destination URL", {
      exact: true,
    });
    await expect(destination).toHaveValue("https://t.me/telegram");
    await expect(destination).toBeFocused();
    await expect(destination).toBeInViewport();

    await page
      .getByRole("searchbox", { name: "Search applications or link types" })
      .fill("Instagram profile");
    await page.getByRole("button", { name: "Instagram profile" }).click();
    await page.getByLabel("Username").fill("openai");
    await expect(page.getByLabel("Link preview")).toHaveValue(
      "https://instagram.com/openai",
    );
    await expect(page.getByText("HTTPS fallback · App opening untested")).toBeVisible();
  });

  test("all seeded templates are public and Telegram, WhatsApp and HTTPS aliases create successfully", async ({
    page,
  }) => {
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
      const catalogueBody = (await catalogue.json()) as {
        enabledTemplateIds: string[];
      };
      expect(catalogueBody.enabledTemplateIds).toHaveLength(52);
      expect(catalogueBody.enabledTemplateIds).toContain("telegram-native");
      expect(catalogueBody.enabledTemplateIds).toContain("website");
      for (const templateId of [
        "snapchat-profile",
        "instagram-profile",
        "instagram-post",
        "facebook-profile",
        "messenger-chat",
        "tiktok-profile",
        "x-profile",
        "linkedin-profile",
        "discord-invite",
        "reddit-community",
        "pinterest-pin",
        "signal-chat",
        "viber-chat",
        "netflix-title",
        "twitch-channel",
        "soundcloud-track",
        "waze-navigation",
        "uber-destination",
        "zoom-meeting",
        "teams-chat",
        "slack-channel",
        "notion-page",
        "amazon-product",
        "steam-app",
        "whatsapp-share-link",
      ]) {
        expect(catalogueBody.enabledTemplateIds, templateId).toContain(templateId);
      }

      await page
        .getByRole("searchbox", { name: "Search applications or link types" })
        .fill("Telegram");
      await expect(
        page.getByRole("button", { name: "Telegram profile" }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Telegram app" })).toBeVisible();
      await page.getByRole("button", { name: "Telegram app" }).click();
      await page.getByLabel("Username").fill("telegram");
      await expect(page.getByLabel("Link preview")).toHaveValue(
        "https://t.me/telegram",
      );
      await page.getByRole("button", { name: "Use link" }).click();
      await expect(
        page.getByLabel("URL Shortener Destination URL", { exact: true }),
      ).toHaveValue("https://t.me/telegram");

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
        appName: string;
        contentType: string;
      };
      createdSlugs.push(telegramCreated.slug);
      expect(telegramCreated).toMatchObject({
        destinationType: "web",
        templateId: "telegram-profile",
        appName: "Telegram",
        contentType: "Channel or public post",
      });

      await page
        .getByRole("searchbox", { name: "Search applications or link types" })
        .fill("WhatsApp share link");
      await page.getByRole("button", { name: "WhatsApp share link" }).click();
      const whatsappDestination = "https://example.com/whatsapp-destination";
      await expect(
        page.getByLabel("Generate HTTPS destination URL", { exact: true }),
      ).toHaveCount(1);
      await page
        .getByLabel("Generate HTTPS destination URL", { exact: true })
        .fill(whatsappDestination);
      await expect(page.getByLabel("Link preview")).toHaveValue(
        `https://wa.me/?text=${encodeURIComponent(whatsappDestination)}`,
      );
      await page.getByRole("button", { name: "Use link" }).click();
      await expect(
        page.getByLabel("URL Shortener Destination URL", { exact: true }),
      ).toHaveValue(`https://wa.me/?text=${encodeURIComponent(whatsappDestination)}`);
      await expect(page.getByLabel("Content type")).toHaveValue("share");

      const whatsappAlias = `H${randomUUID().replaceAll("-", "").slice(0, 6)}`;
      await page.getByLabel("Custom short code (optional)").fill(whatsappAlias);
      await expect(page.locator(".availability")).toHaveText("Available");
      const whatsappResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/shortener") &&
          response.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Shorten URL" }).click();
      const whatsappResponse = await whatsappResponsePromise;
      expect(whatsappResponse.status()).toBe(201);
      const whatsappCreated = (await whatsappResponse.json()) as {
        slug: string;
        destinationType: string;
        templateId: string;
        hasAppRoute: boolean;
      };
      createdSlugs.push(whatsappCreated.slug);
      expect(whatsappCreated).toMatchObject({
        destinationType: "web",
        templateId: "whatsapp-share-link",
        hasAppRoute: true,
      });

      const websiteAlias = `W${randomUUID().replaceAll("-", "").slice(0, 6)}`;
      const websiteAvailability = await page.evaluate(async (alias) => {
        const response = await fetch(
          `/api/shortener/availability?slug=${encodeURIComponent(alias)}`,
        );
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

  test("external URI short links attempt automatic launch and retain manual fallback", async ({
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
      expect(response.body.hasAppRoute).toBe(true);
      slug = response.body.slug as string;

      await page.goto(response.body.shortUrl as string);
      await expect(
        page.getByRole("heading", { name: "Open Default email app" }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Open in app" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Open in browser" })).toHaveAttribute(
        "href",
        "https://fallback.example/",
      );
      await expect(page.getByRole("link", { name: "Cancel" })).toHaveAttribute(
        "href",
        "/",
      );
      await expect(page.getByText(/Detected: Default email app/)).toBeVisible();
      await expect(
        page.getByText("mailto:person@example.com?subject=Hello", { exact: true }),
      ).toHaveCount(0);

      await expect(page.locator(".opening-app-choice")).toHaveAttribute(
        "href",
        "mailto:person@example.com?subject=Hello",
      );
      // Headless browsers may deny external protocol launch; the attempted opening
      // and fallback are observable, not real app availability.
      await expect(
        page.getByText("Opening destination. If it does not open, use a button below."),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Open in browser" })).toBeVisible();
      const records =
        await sql()`SELECT count(*)::int AS n FROM smartlink_clicks WHERE smartlink_id=(SELECT id FROM smartlinks WHERE slug=${slug})`;
      expect(records[0].n).toBe(0);

      await page.goto(`/open-app/${slug}`);
      await expect(page).toHaveURL(new RegExp(`/${slug}$`));
      await expect(page.getByRole("link", { name: "Open in app" })).toBeVisible();
    } finally {
      if (slug) await sql()`DELETE FROM smartlinks WHERE slug=${slug}`;
    }
  });

  test("allowlisted HTTPS app links are stored as app-launch templates", async ({
    page,
  }) => {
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
      expect(response.body.hasAppRoute).toBe(true);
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
  }, testInfo) => {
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
      const form = page.locator(".shortener-form");
      const shortenerError = page
        .getByRole("region", { name: "URL Shortener", exact: true })
        .getByRole("alert", { name: "URL shortener error", exact: true });
      await expect(form).toHaveAttribute("data-hydrated", "true");
      await page
        .getByLabel("URL Shortener Destination URL", { exact: true })
        .fill(destinationUrl);

      const submit = page.getByRole("button", { name: "Shorten URL" });
      await expect(submit).toBeEnabled();
      await submit.scrollIntoViewIfNeeded();
      const createResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/shortener") &&
          response.request().method() === "POST",
        { timeout: 20000 },
      );
      if (testInfo.project.use.hasTouch) await submit.tap();
      else await submit.click();

      const createResponse = await createResponsePromise.catch(
        async (error: unknown) => {
          const visibleError = await shortenerError
            .textContent({ timeout: 1000 })
            .catch(() => null);
          const hydrated = await form.getAttribute("data-hydrated");
          const enabled = await submit.isEnabled().catch(() => false);
          throw new Error(
            `No POST /api/shortener response in ${testInfo.project.name}; ` +
              `hydrated=${hydrated}; submitEnabled=${enabled}; ` +
              `visibleError=${visibleError ?? "none"}; cause=${String(error)}`,
          );
        },
      );
      const createResponseBody = await createResponse.text();
      expect(
        createResponse.status(),
        `${testInfo.project.name} POST /api/shortener expected HTTP 201; ` +
          `received HTTP ${createResponse.status()}; body=${createResponseBody}`,
      ).toBe(201);
      const createdBody = JSON.parse(createResponseBody) as {
        slug?: string;
        shortUrl?: string;
      };
      expect(
        createdBody.slug,
        `${testInfo.project.name} create response slug; body=${createResponseBody}`,
      ).toMatch(/^[A-Za-z0-9_-]{4,32}$/);
      expect(
        createdBody.shortUrl,
        `${testInfo.project.name} create response shortUrl; body=${createResponseBody}`,
      ).toBeTruthy();
      createdSlug = createdBody.slug ?? null;

      await expect(
        page.getByRole("heading", { name: "Your short URL is ready" }),
      ).toBeVisible();

      const shortUrl = (await page.locator(".short-url-result").innerText()).trim();
      expect(shortUrl).toBe(createdBody.shortUrl);
      const plainShortUrl = new URL(shortUrl);
      const parsedShortUrl = new URL(shortUrl);
      const slug = parsedShortUrl.pathname.slice(1);
      expect(slug).toBe(createdBody.slug);
      expect(slug).toMatch(/^[A-Za-z0-9_-]{4,32}$/);

      const qr = page.getByRole("region", { name: "Dynamic QR code" });
      await expect(qr).toBeVisible();
      const image = qr.getByRole("img", { name: /QR code for .*qr=1/ });
      await expect(image).toBeVisible();
      await expect(image).toHaveAttribute("alt", /^QR code for https:\/\//);
      await expect
        .poll(
          () => image.evaluate((element) => (element as HTMLImageElement).naturalWidth),
          { timeout: 10000 },
        )
        .toBeGreaterThan(0);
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
      await expect(page.getByRole("heading", { name: "Open your link" })).toBeVisible();
      await expect(
        page.getByText("destination.example", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "The three-second countdown automatically opens your destination. Cancel or close this page before the countdown ends to prevent opening.",
        ),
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
      const disabledState = (
        await db`
        SELECT status FROM smartlinks WHERE id=${smartlinkId}::uuid
      `
      )[0] as { status: string } | undefined;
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
