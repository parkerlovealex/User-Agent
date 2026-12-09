import { expect, test, type APIRequestContext } from "@playwright/test";
import { calculateSubnet, parseAddress } from "../src/lib/subnet";
import { normalizeDomain, parseToolLookup, reverseName } from "../src/lib/tool-input";
import { decodeDnsResult } from "../src/lib/tool-dns";

const origin = "http://127.0.0.1:3000";
const headers = { Origin: origin, "Content-Type": "application/json" };
const lookup = { kind: "ip", target: "8.8.8.8", honeypot: "" };

async function consent(request: APIRequestContext) {
  const response = await request.post("/api/consent", {
    headers,
    data: { action: "agree", version: "accepted.v1" },
  });
  expect(response.status()).toBe(200);
}

test("IPv4 CIDR arithmetic covers conventional and point-to-point ranges", () => {
  expect(calculateSubnet("192.168.1.25/24")).toMatchObject({
    network: "192.168.1.0/24",
    mask: "255.255.255.0",
    broadcast: "192.168.1.255",
    firstUsable: "192.168.1.1",
    lastUsable: "192.168.1.254",
    usable: "254",
    total: "256",
  });
  expect(calculateSubnet("10.0.0.5/31")).toMatchObject({
    firstUsable: "10.0.0.4",
    lastUsable: "10.0.0.5",
    broadcast: null,
    usable: "2",
  });
  expect(calculateSubnet("10.0.0.5/32")).toMatchObject({
    firstUsable: "10.0.0.5",
    usable: "1",
  });
  expect(calculateSubnet("255.255.255.255/0")?.total).toBe("4294967296");
});

test("IPv6 arithmetic is exact at /0, /64 and /128", () => {
  expect(calculateSubnet("2001:db8::1/64")).toMatchObject({
    network: "2001:db8::/64",
    last: "2001:db8::ffff:ffff:ffff:ffff",
    total: "18446744073709551616",
    broadcast: null,
  });
  expect(calculateSubnet("::/0")?.total).toBe(
    "340282366920938463463374607431768211456",
  );
  expect(calculateSubnet("::1/128")?.first).toBe("::1");
  expect(parseAddress("::ffff:192.0.2.1")?.version).toBe(6);
});

test("malformed addresses, prefixes, DNS names and payloads are rejected", () => {
  for (const input of [
    "1.2.3.256/24",
    "1.2.3.4/33",
    ":::/64",
    "::/129",
    "fe80::1%eth0/64",
    "1.2.3.4/-1",
  ])
    expect(calculateSubnet(input)).toBeNull();
  for (const input of [
    "https://example.com",
    "example.com:443",
    "host.local",
    "localhost",
    "127.0.0.1",
  ])
    expect(normalizeDomain(input)).toBeNull();
  expect(normalizeDomain("EXAMPLE.COM.")).toBe("example.com");
  expect(parseToolLookup({ ...lookup, honeypot: "spam" })).toBeNull();
  expect(
    parseToolLookup({
      kind: "dns",
      target: "example.com",
      recordType: "ANY",
      honeypot: "",
    }),
  ).toBeNull();
  expect(reverseName("8.8.4.4")).toBe("4.4.8.8.in-addr.arpa");
});

test("DNS decoder distinguishes NXDOMAIN, empty responses and malformed data", () => {
  expect(decodeDnsResult({ Status: 3 }, "example.com", "A")).toMatchObject({
    status: 3,
    answers: [],
  });
  expect(
    decodeDnsResult(
      {
        Status: 0,
        AD: true,
        Answer: [{ name: "example.com.", type: 1, TTL: 300, data: "192.0.2.1" }],
      },
      "example.com",
      "A",
    ),
  ).toMatchObject({ authenticated: true, answers: [{ ttl: 300, data: "192.0.2.1" }] });
  expect(() =>
    decodeDnsResult({ Status: 0, Answer: [{ name: 42 }] }, "example.com", "A"),
  ).toThrow();
});

test("lookup endpoint rejects pre-consent calls", async ({ request }) => {
  const response = await request.post("/api/tools/lookup", { headers, data: lookup });
  expect(response.status()).toBe(403);
  expect(response.headers()["set-cookie"]).toBeUndefined();
});

test("lookup endpoint rejects foreign origins and non-public IPs after consent", async ({
  request,
}) => {
  await consent(request);
  const foreign = await request.post("/api/tools/lookup", {
    headers: { ...headers, Origin: "https://attacker.invalid" },
    data: lookup,
  });
  expect(foreign.status()).toBe(403);
  const privateIp = await request.post("/api/tools/lookup", {
    headers,
    data: { ...lookup, target: "127.0.0.1" },
  });
  expect(privateIp.status()).toBe(400);
  const invalid = await request.post("/api/tools/lookup", {
    headers,
    data: { ...lookup, target: "https://example.com" },
  });
  expect(invalid.status()).toBe(400);
});

test("remote lookup fails closed without the database-backed limiter", async ({
  request,
}) => {
  await consent(request);
  const response = await request.post("/api/tools/lookup", { headers, data: lookup });
  expect(response.status()).toBe(503);
  expect(await response.json()).toEqual({
    error: "Lookup service is unavailable. Please retry later.",
  });
});

test("direct subnet route gates consent and calculates locally at narrow widths", async ({
  page,
}) => {
  let lookupRequests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/tools/lookup")) lookupRequests++;
  });
  await page.goto("/tools/subnet-calculator");
  await expect(
    page.getByRole("heading", { name: "Before you use the checker" }),
  ).toBeVisible();
  await expect(page.getByLabel("IP address and CIDR prefix")).toHaveCount(0);
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await page.getByLabel("IP address and CIDR prefix").fill("2001:db8::1/64");
  await page.getByRole("button", { name: "Calculate subnet" }).click();
  await expect(page.getByText("18446744073709551616", { exact: true })).toBeVisible();
  for (const width of [320, 360, 768, 1280, 1536, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
  }
  expect(lookupRequests).toBe(0);
});

test("DNS result UI shows resolver status and long values using an explicit fixture", async ({
  page,
}) => {
  const value = "v=" + "a".repeat(250);
  await page.route("**/api/tools/lookup", (route) =>
    route.fulfill({
      status: 200,
      json: {
        kind: "dns",
        target: "example.com",
        recordType: "TXT",
        status: 0,
        authenticated: false,
        truncated: false,
        answers: [{ name: "example.com.", type: 16, ttl: 300, data: value }],
      },
    }),
  );
  await page.goto("/tools/dns-lookup");
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await page.getByLabel("Record type").selectOption("TXT");
  await page.getByLabel("DNS name").fill("example.com");
  await page.getByRole("button", { name: "Look up DNS" }).click();
  await expect(page.getByText(value, { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 900 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
});

test("IP tool presents real no-database failure rather than fabricated results", async ({
  page,
}) => {
  await page.goto("/tools/ip-lookup");
  await page.getByRole("button", { name: "Agree & Continue" }).click();
  await page.getByLabel("Public IP address").fill("8.8.8.8");
  await page.getByRole("button", { name: "Look up IP" }).click();
  const lookupError = page.locator('#lookup-error[role="alert"]');
  await expect(lookupError).toBeVisible();
  await expect(lookupError).toHaveText(
    "Lookup service is unavailable. Please retry later.",
  );
  await expect(page.getByRole("heading", { name: "IP lookup result" })).toHaveCount(0);
});
