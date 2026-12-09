import { expect, test } from "@playwright/test";
import { protectCsvValue } from "../src/lib/admin-csv";

test.describe("admin pages", () => {
  test("redirects unauthenticated overview requests to sign-in", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
  });

  test("redirects unauthenticated visitor-record requests to sign-in", async ({
    page,
  }) => {
    await page.goto("/admin/records");
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test("does not collect admin page views after visitor consent", async ({ page }) => {
    let collectionRequests = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/collect")) collectionRequests += 1;
    });
    await page.goto("/");
    const firstCollection = page.waitForResponse((response) =>
      response.url().endsWith("/api/collect"),
    );
    await page.getByRole("button", { name: "Agree & Continue" }).click();
    await firstCollection;
    await page.goto("/admin/login");
    await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
    expect(collectionRequests).toBe(1);
    const secondCollection = page.waitForResponse((response) =>
      response.url().endsWith("/api/collect"),
    );
    await page.goto("/");
    await secondCollection;
    expect(collectionRequests).toBe(2);
  });
});

test.describe("admin read access", () => {
  test("does not expose CSV records without an admin session", async ({ request }) => {
    const response = await request.get("/api/admin/export");
    expect(response.status()).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: "Authentication required.",
    });
  });
});

test.describe("admin mutation protection", () => {
  test("rejects cross-origin record deletion before authentication", async ({
    request,
  }) => {
    const response = await request.delete(
      "/api/admin/records/00000000-0000-4000-8000-000000000001",
      {
        headers: { Origin: "https://attacker.invalid" },
      },
    );
    expect(response.status()).toBe(403);
  });

  test("requires an admin session before deleting a record", async ({ request }) => {
    const response = await request.delete(
      "/api/admin/records/00000000-0000-4000-8000-000000000001",
      { headers: { Origin: "http://127.0.0.1:3000" } },
    );
    expect(response.status()).toBe(401);
  });
});

test.describe("admin login protection", () => {
  test("rejects a foreign-origin login request before database access", async ({
    request,
  }) => {
    const response = await request.post("/api/admin/login", {
      headers: {
        Origin: "https://attacker.invalid",
        "Content-Type": "application/json",
      },
      data: {
        email: "karn.sudipto@gmail.com",
        password: "not-a-real-password",
        website: "",
      },
    });
    expect(response.status()).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: "Request origin rejected.",
    });
  });
});

test.describe("admin login honeypot", () => {
  test("rejects a filled login honeypot before database access", async ({
    request,
  }) => {
    const response = await request.post("/api/admin/login", {
      headers: {
        Origin: "http://127.0.0.1:3000",
        "Content-Type": "application/json",
      },
      data: {
        email: "karn.sudipto@gmail.com",
        password: "not-a-real-password",
        website: "automated-spam",
      },
    });
    expect(response.status()).toBe(400);
  });
});

test.describe("admin login database dependency", () => {
  test("fails closed when the database is unavailable", async ({ request }) => {
    const response = await request.post("/api/admin/login", {
      headers: {
        Origin: "http://127.0.0.1:3000",
        "Content-Type": "application/json",
      },
      data: {
        email: "karn.sudipto@gmail.com",
        password: "not-a-real-password",
        website: "",
      },
    });
    expect(response.status()).toBe(503);
    expect(response.headers()["set-cookie"]).toBeUndefined();
  });
});

test.describe("CSV formula-injection protection", () => {
  test("prefixes spreadsheet formula starters", () => {
    for (const value of [
      "=SUM(A1:A2)",
      "+CMD",
      "-1+2",
      "@SUM(1,2)",
      "\t=1+1",
      "\uFEFF=1+1",
    ]) {
      expect(protectCsvValue(value)).toBe(`"'${value.replaceAll('"', '""')}"`);
    }
  });

  test("quotes commas, line breaks and embedded quotes", () => {
    expect(protectCsvValue('City, "Region"')).toBe('"City, ""Region"""');
    expect(protectCsvValue("line one\nline two")).toBe('"line one\nline two"');
  });
});

test("does not confirm logout when database revocation fails", async ({ request }) => {
  const response = await request.post("/api/admin/logout", {
    headers: {
      Origin: "http://127.0.0.1:3000",
      Cookie: `ua_admin_session=${"A".repeat(43)}`,
    },
  });
  expect(response.status()).toBe(503);
  expect(await response.json()).toEqual({
    error: "Sign-out could not be confirmed. Please retry.",
  });
  expect(response.headers()["set-cookie"]).toBeUndefined();
  expect(response.headers()["cache-control"]).toBe("private, no-store, max-age=0");
});

test("logout without a session is idempotent", async ({ request }) => {
  const response = await request.post("/api/admin/logout", {
    headers: { Origin: "http://127.0.0.1:3000" },
  });
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ signedOut: true });
  expect(response.headers()["set-cookie"]).toContain("Max-Age=0");
});

test("rejects foreign-origin logout", async ({ request }) => {
  const response = await request.post("/api/admin/logout", {
    headers: { Origin: "https://attacker.invalid" },
  });
  expect(response.status()).toBe(403);
  expect(response.headers()["set-cookie"]).toBeUndefined();
});
