import { expect, test } from "@playwright/test";
import { isPublicIp } from "../src/lib/request-security";
import { parseCollectionPayload } from "../src/lib/collection-validation";
import { protectCsvValue } from "../src/lib/admin-csv";
import { detectClient } from "../src/lib/user-agent-detection";

const origin = "http://127.0.0.1:3000";
const eventId = "12345678-1234-4234-8234-123456789abc";

function payloadRequest(path: string, referrer: string) {
  return new Request(`${origin}/api/collect`, {
    method: "POST",
    headers: { Host: "127.0.0.1:3000", "Content-Type": "application/json" },
    body: JSON.stringify({ eventId, path, referrer, honeypot: "" }),
  });
}

test("consent proof cannot be paired with a different session token", async ({
  request,
}) => {
  const accepted = await request.post("/api/consent", {
    headers: { Origin: origin },
    data: { action: "agree", version: "accepted.v1" },
  });
  expect(accepted.status()).toBe(200);
  const cookies = (await request.storageState()).cookies;
  expect(cookies.find((cookie) => cookie.name === "ua_session")).toBeDefined();
  const cookie = cookies
    .map(
      (entry) =>
        `${entry.name}=${entry.name === "ua_session" ? "B".repeat(43) : entry.value}`,
    )
    .join("; ");
  const rejected = await request.post("/api/collect", {
    headers: { Origin: origin, Cookie: cookie },
    data: { eventId, path: "/", honeypot: "" },
  });
  expect(rejected.status()).toBe(403);
});

test("collection rejects admin and unknown paths and minimizes referrers", async () => {
  for (const path of ["/admin", "/admin/records", "/unknown", "/%61dmin"]) {
    expect(await parseCollectionPayload(payloadRequest(path, ""))).toBeNull();
  }
  const external = await parseCollectionPayload(
    payloadRequest("/", "https://example.com/private/token?q=secret#fragment"),
  );
  expect(external?.referrer).toBe("https://example.com");
  const internal = await parseCollectionPayload(
    payloadRequest("/", `${origin}/privacy?secret=1`),
  );
  expect(internal?.referrer).toBe(`${origin}/privacy`);
  const admin = await parseCollectionPayload(
    payloadRequest("/", `${origin}/admin/records`),
  );
  expect(admin?.referrer).toBeNull();
});

test("special-use IPv6 addresses are excluded from external IP lookup", () => {
  for (const ip of [
    "::1",
    "::ffff:8.8.8.8",
    "2001:db8::1",
    "2001:0::1",
    "2002::1",
    "3fff::1",
    "fd00::1",
    "192.0.2.1",
  ]) {
    expect(isPublicIp(ip)).toBe(false);
  }
  expect(isPublicIp("8.8.8.8")).toBe(true);
  expect(isPublicIp("2606:4700:4700::1111")).toBe(true);
});

test("browser engine token is not an Apple device identifier", () => {
  const result = detectClient(
    "Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36",
    null,
    new Headers(),
  );
  expect(result.device.vendor).toBe("Samsung");
  const unknown = detectClient("UnrecognizedClient/1.0", null, new Headers());
  expect(unknown.device.type).toBeNull();
  expect(unknown.traffic.classification).toBe("unknown");
});

test("consent and login reject oversized UTF-8 bodies", async ({ request }) => {
  for (const [path, size] of [
    ["/api/consent", 256],
    ["/api/admin/login", 2048],
  ] as const) {
    const response = await request.post(path, {
      headers: { Origin: origin, "Content-Type": "application/json" },
      data: JSON.stringify({ value: "é".repeat(size) }),
    });
    expect(response.status()).toBe(400);
  }
});

test("public HTML is not cacheable and nonce changes between requests", async ({
  request,
}) => {
  const first = await request.get("/");
  const second = await request.get("/");
  expect(first.headers()["cache-control"]).toContain("no-store");
  const nonce = (response: typeof first) =>
    response.headers()["content-security-policy"]?.match(/'nonce-([^']+)'/)?.[1];
  expect(nonce(first)).toBeTruthy();
  expect(nonce(second)).toBeTruthy();
  expect(nonce(first)).not.toBe(nonce(second));
});

test("skip link moves keyboard focus to main content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
});

test("CSV protects full-width formula starters and leading line controls", () => {
  for (const value of [
    "＝1+1",
    "＋1",
    "－1",
    "＠SUM(A1)",
    "\tplain",
    "\rplain",
    "\nplain",
  ]) {
    expect(protectCsvValue(value)).toBe(`"'${value}"`);
  }
});
