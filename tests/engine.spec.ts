import { createHmac, randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { neon } from "@neondatabase/serverless";
import { collectionNotice } from "../src/lib/notice";
import {
  accept,
  authenticateAdmin,
  destination,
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
const simulatedEdge = "http://127.0.0.1:3001";
const ua =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36";
const device = {
  ua,
  cores: 8,
  touch: 0,
  platform: "Linux x86_64",
  memory: 8,
  timezone: "UTC",
  timezoneOffset: 0,
  language: "en-GB",
  screenWidth: 1920,
  screenHeight: 1080,
  viewportWidth: 1440,
  viewportHeight: 900,
  webgl: "Example renderer",
  apis: ["webgl", "Intl"],
  hints: {
    platform: "Linux",
    architecture: "x86",
    bitness: "64",
    brands: [{ brand: "Chromium", version: "130" }],
  },
};
const grantFor = async (api: APIRequestContext, slug: string) =>
  accept(api, await opening(api, slug));

test(
  "consented model-code visit grows the catalog with strict proof and honest empty fields",
  async ({ request }) => {
    const link = await newLink(request);
    const db = sql();
    const modelCode = `SM-Z${randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const androidUa =
      `Mozilla/5.0 (Linux; Android 14; ${modelCode} Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36 PDA/Z${modelCode.slice(4)}XXU3AXI1 SecurityPatch/2026-10-01 SKU/${modelCode}EU [FBAN/FB4A;FBAV/490.1.0.0.0;FBBV/123456;FBMF/Samsung;FBMD/${modelCode};]`;
    try {
      const proof = await grantFor(request, link.slug);
      const response = await request.post("/api/collect", {
        headers: {
          Origin: origin,
          "User-Agent": androidUa,
          "Accept-Language": "en-GB",
          "X-Smartlink-Consent": proof,
        },
        data: {
          ua: androidUa,
          platform: "Linux armv8l",
          cores: 8,
          memory: 8,
          touch: 5,
          screenWidth: 412,
          screenHeight: 915,
          viewportWidth: 412,
          viewportHeight: 850,
          dpr: 3,
          webgl: "Qualcomm Adreno (TM) 750",
          language: "en-GB",
          timezone: "UTC",
          timezoneOffset: 0,
          hints: {
            platform: "Android",
            platformVersion: "14",
            model: modelCode,
            architecture: "ARM",
            bitness: "64",
            brands: [{ brand: "Chromium", version: "120" }],
            fullVersionList: [
              { brand: "Android WebView", version: "120.0.6099.144" },
              { brand: "Chromium", version: "120.0.6099.144" },
            ],
          },
        },
      });
      expect(response.status(), await response.text()).toBe(200);
      const rows = await db`
        SELECT d.model_code,d.brand,d.completeness_score,d.missing_fields,
          d.field_evidence,d.evidence_grade_per_field,d.capture_session_binding,
          b.has_fingerprint,c.deep_ua_signals
        FROM device_catalog d
        JOIN device_catalog_capture_bindings b ON b.model_code=d.model_code
        JOIN smartlink_clicks c ON c.id=b.click_id
        WHERE c.smartlink_id=${link.id}::uuid AND d.model_code=${modelCode}
      `;
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        model_code: modelCode,
        brand: "Samsung",
        has_fingerprint: true,
        capture_session_binding: {
          strict_tier: true,
          binding_method: "retained_click_id_plus_fingerprint_v1",
        },
        deep_ua_signals: {
          modelCode,
          buildId: "UP1A.231005.007",
          firmwarePdaVersion: expect.any(String),
        },
      });
      expect(Number(rows[0].completeness_score)).toBeGreaterThan(0);
      expect(rows[0].missing_fields).toContain("ppi");
      expect(rows[0].missing_fields).toContain("chipset");
      expect(rows[0].field_evidence.model_code.source_url).toBeNull();
      expect(rows[0].evidence_grade_per_field.model_code).toBe("verified");

      const queue = await db`
        SELECT status,missing_fields
        FROM device_catalog_missing_queue
        WHERE model_code=${modelCode}
      `;
      expect(queue).toHaveLength(1);
      expect(queue[0].status).toBe("pending");
      expect(queue[0].missing_fields).toContain("ppi");

      const identityExport = await request.get(
        `/api/admin/catalog/export?format=json&section=device_identity&modelCode=${encodeURIComponent(modelCode)}`,
      );
      expect(identityExport.status()).toBe(200);
      const identityRows = await identityExport.json();
      expect(identityRows).toHaveLength(1);
      expect(identityRows[0].fields.model_code.value).toBe(modelCode);
      expect(identityRows[0].fields.model_code.evidence_grade).toBe("verified");

      const proofExport = await request.get(
        `/api/admin/catalog/export?format=csv&section=proof&modelCode=${encodeURIComponent(modelCode)}`,
      );
      expect(proofExport.status()).toBe(200);
      const proofCsv = await proofExport.text();
      expect(proofCsv).toContain("source_url");
      expect(proofCsv).toContain(modelCode);
      expect(proofCsv).toContain("verified");
    } finally {
      await request.delete("/api/admin/smartlinks/" + link.id, {
        headers: same,
        data: { confirm: link.id },
      });
      await db`DELETE FROM device_catalog WHERE model_code=${modelCode}`;
    }
  },
);

test(
  "Client-Hints-only model candidates do not create catalog rows",
  async ({ request }) => {
    const link = await newLink(request);
    const db = sql();
    const modelCode = `SM-Y${randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const androidUa =
      "Mozilla/5.0 (Linux; Android 14; K Build/UP1A.231005.007) AppleWebKit/537.36 Chrome/120.0.6099.144 Mobile Safari/537.36";
    try {
      const proof = await grantFor(request, link.slug);
      const response = await request.post("/api/collect", {
        headers: {
          Origin: origin,
          "User-Agent": androidUa,
          "Accept-Language": "en-GB",
          "X-Smartlink-Consent": proof,
        },
        data: {
          ua: androidUa,
          cores: 8,
          memory: 8,
          screenWidth: 412,
          screenHeight: 915,
          dpr: 3,
          hints: {
            platform: "Android",
            platformVersion: "14",
            model: modelCode,
            architecture: "ARM",
            bitness: "64",
          },
        },
      });
      expect(response.status(), await response.text()).toBe(200);
      const [visit] = await db`
        SELECT deep_ua_signals
        FROM smartlink_clicks
        WHERE smartlink_id=${link.id}::uuid
      `;
      expect(visit.deep_ua_signals.modelCode).toBe(modelCode);
      expect(visit.deep_ua_signals.modelCodeSource).toBe("client_hint");
      expect(
        await db`SELECT model_code FROM device_catalog WHERE model_code=${modelCode}`,
      ).toHaveLength(0);
    } finally {
      await request.delete("/api/admin/smartlinks/" + link.id, {
        headers: same,
        data: { confirm: link.id },
      });
      await db`DELETE FROM device_catalog WHERE model_code=${modelCode}`;
    }
  },
);

function collect(api: APIRequestContext, proof: string, data: object, ip?: string) {
  const host = ip ? simulatedEdge : origin;
  return api.post(host + "/api/collect", {
    headers: {
      Origin: host,
      "User-Agent": ua,
      "Accept-Language": "en-GB",
      "X-Smartlink-Consent": proof,
      ...(ip ? { "x-vercel-forwarded-for": ip } : {}),
    },
    data,
  });
}
// The test server uses random process-local secrets. Recreate a valid but stale fixture without a 15-minute wait.
function expiredFixture(token: string) {
  const parts = token.split(".");
  parts[4] = String(Date.now() - 20 * 60_000);
  const payload = parts.slice(0, -1).join(".");
  const signature = createHmac("sha256", process.env.SMARTLINK_TEST_SESSION_SECRET!)
    .update(collectionNotice(1, ""))
    .update("\0")
    .update(payload)
    .digest("base64url");
  return payload + "." + signature;
}
test("unique slugs, safe URL validation and disabled links with outstanding choices", async ({
  request,
}) => {
  const link = await newLink(request),
    db = sql();
  const input = {
    name: link.name,
    status: "active",
    destination_url: destination,
    fallback_url: fallback,
  };
  const post = (overrides: object) =>
    request.post("/api/admin/smartlinks", {
      headers: same,
      data: { ...input, ...overrides },
    });
  try {
    expect((await post({ slug: link.slug })).status()).toBe(409);
    expect(
      (
        await request.delete("/api/admin/smartlinks/" + link.id, { headers: same })
      ).status(),
    ).toBe(400);
    for (const value of [
      { slug: "invalid/name" },
      { destination_url: "data:text/plain,no" },
      { fallback_url: "//untrusted.example/" },
      { fallback_url: "javascript:void(0)" },
    ])
      expect((await post(value)).status()).toBe(400);
    expect(
      (await request.get("/s/unknown-" + randomUUID().slice(0, 10))).status(),
    ).toBe(404);
    const grant = await grantFor(request, link.slug),
      token = await opening(request, link.slug);
    expect(
      (
        await request.patch("/api/admin/smartlinks/" + link.id, {
          headers: same,
          data: { ...input, status: "inactive" },
        })
      ).status(),
    ).toBe(204);
    const disabledState = (await db`
      SELECT status FROM smartlinks WHERE id=${link.id}::uuid
    `)[0] as { status: string } | undefined;
    expect(disabledState?.status).toBe("inactive");
    expect((await request.get("/s/" + link.slug)).status()).toBe(404);
    expect((await collect(request, grant, device)).status()).toBe(409);
    for (const decision of ["accept", "decline"])
      expect(
        (
          await request.post("/api/consent", {
            headers: same,
            data: { decision, opening: token },
          })
        ).status(),
      ).toBe(409);
    expect(
      await db`SELECT id FROM smartlink_clicks WHERE smartlink_id=${link.id}`,
    ).toHaveLength(0);
  } finally {
    await request.delete("/api/admin/smartlinks/" + link.id, {
      headers: same,
      data: { confirm: link.id },
    });
  }
});
test("opening and grant expiry, strict payloads, single-use consent, anonymous rejection counters", async ({
  request,
}) => {
  const link = await newLink(request),
    db = sql();
  const choose = (token: string, decision: string) =>
    request.post("/api/consent", { headers: same, data: { opening: token, decision } });
  try {
    const token = await opening(request, link.slug);
    expect((await choose(expiredFixture(token), "accept")).status()).toBe(403);
    const grant = await accept(request, token);
    expect((await choose(token, "decline")).status()).toBe(409);
    expect((await collect(request, expiredFixture(grant), device)).status()).toBe(403);
    expect(
      (
        await request.post("/api/collect", {
          headers: { Origin: "https://other.example", "X-Smartlink-Consent": grant },
          data: device,
        })
      ).status(),
    ).toBe(403);
    expect(
      (await collect(request, grant, { ...device, redirect: destination })).status(),
    ).toBe(400);
    expect((await collect(request, grant, device)).status()).toBe(409);
    expect(
      (
        await collect(request, await grantFor(request, link.slug), {
          ua: "x".repeat(33000),
        })
      ).status(),
    ).toBe(400);
    const wrongType = await request.post("/api/collect", {
      headers: {
        ...same,
        "X-Smartlink-Consent": await grantFor(request, link.slug),
        "Content-Type": "text/plain",
      },
      data: "{}",
    });
    expect(wrongType.status()).toBe(415);
    const rejected =
      await db`SELECT reason,trust_score,risk_level,negative_reasons,trust_score_version,trust_evidence_categories FROM smartlink_security_counts WHERE expires_at>now()`;
    for (const reason of ["invalid_payload", "invalid_token"])
      expect(rejected).toContainEqual(
        expect.objectContaining({
          reason,
          risk_level: "Critical",
          negative_reasons: [expect.any(String)],
          trust_score_version: "trust-v2.0",
          trust_evidence_categories: ["abuse_indicators"],
        }),
      );
    expect(
      await db`SELECT id FROM smartlink_clicks WHERE smartlink_id=${link.id}`,
    ).toHaveLength(0);
    const decline = await opening(request, link.slug);
    expect(await (await choose(decline, "decline")).json()).toEqual({
      redirect: fallback,
    });
    expect((await choose(decline, "accept")).status()).toBe(409);
    const declined =
      await db`SELECT * FROM smartlink_clicks WHERE smartlink_id=${link.id}`;
    expect(declined).toHaveLength(1);
    expect(declined[0]).toMatchObject({
      consent_status: "declined",
      click_reference: null,
      ip_address: null,
      user_agent: null,
      trust_score: null,
      fingerprint_hash: null,
      raw_payload: null,
      client_hints: {},
      normalized_signals: {},
      trust_score_version: null,
      trust_evidence_categories: [],
      fingerprint_v2_hash: null,
      fingerprint_v2_version: null,
      fingerprint_v2_signals: {},
      fingerprint_v2_duplicate_candidate: false,
      fingerprint_v2_match_count: 0,
      fingerprint_v2_signal_count: 0,
      advanced_signals: {},
      deep_ua_signals: {},
      vercel_metadata: {},
    });
    await expect(
      db`UPDATE smartlink_clicks SET logical_cpu_cores=8 WHERE smartlink_id=${link.id}`,
    ).rejects.toThrow();
    const sparse = await collect(request, await grantFor(request, link.slug), {});
    expect(sparse.status()).toBe(200);
    expect(await sparse.json()).toEqual({ redirect: destination });
    const [record] =
      await db`SELECT fingerprint_hash,duplicate_device,trust_score,ip_address,trust_score_version,fingerprint_v2_version,fingerprint_v2_duplicate_candidate FROM smartlink_clicks WHERE smartlink_id=${link.id} AND consent_status='accepted'`;
    expect(record).toMatchObject({
      fingerprint_hash: null,
      duplicate_device: false,
      ip_address: null,
      trust_score: expect.any(Number),
      trust_score_version: "trust-v2.0",
      fingerprint_v2_version: "v2",
      fingerprint_v2_duplicate_candidate: false,
    });
    const json = await request.get(
      "/api/admin/export?format=json&decision=declined&smartlink=" + link.id,
    );
    expect(await json.json()).toHaveLength(1);
  } finally {
    await request.delete("/api/admin/smartlinks/" + link.id, {
      headers: same,
      data: { confirm: link.id },
    });
  }
});
test("concurrent matching across links and IPs, risk, search, clipboard and confirmed deletion", async ({
  request,
  page,
  baseURL,
}) => {
  const a = await newLink(request),
    b = await newLink(request),
    db = sql();
  const ip1 = "192.0.2.10",
    ip2 = "198.51.100.25",
    concurrentDevice = { ...device, webgl: `Example renderer ${randomUUID()}` };
  try {
    const tokens = await Promise.all([
      grantFor(request, a.slug),
      grantFor(request, b.slug),
    ]);
    const results = await Promise.all([
      collect(request, tokens[0], concurrentDevice, ip1),
      collect(
        request,
        tokens[1],
        { ...concurrentDevice, screenWidth: 1600, viewportWidth: 1400 },
        ip2,
      ),
    ]);
    for (const r of results) {
      expect(r.status()).toBe(200);
      expect(await r.json()).toEqual({ redirect: destination });
    }
    const observations =
      await db`SELECT *,host(ip_address) AS address FROM smartlink_clicks WHERE smartlink_id IN (${a.id},${b.id}) ORDER BY duplicate_device`;
    expect(observations).toHaveLength(2);
    expect(observations.map((r) => r.duplicate_device)).toEqual([false, true]);
    expect(observations.map((r) => r.fingerprint_v2_duplicate_candidate)).toEqual([
      false,
      true,
    ]);
    expect(observations.map((r) => r.fingerprint_v2_hash).filter(Boolean).length).toBe(
      2,
    );
    expect(observations[0].fingerprint_v2_hash).toBe(
      observations[1].fingerprint_v2_hash,
    );
    expect(observations[1].fingerprint_v2_match_count).toBe(1);
    expect(observations.map((r) => r.address).sort()).toEqual([ip1, ip2].sort());
    const hash = observations[0].fingerprint_hash;
    const visitorHash = observations[0].visitor_cookie_hash as string | null;
    expect(visitorHash).toMatch(/^[a-f0-9]{64}$/);
    expect(observations.map((row) => row.visitor_cookie_hash)).toEqual([
      visitorHash,
      visitorHash,
    ]);
    const groupId = `v${visitorHash}`;
    const v2Hash = observations[0].fingerprint_v2_hash;
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    for (const row of observations) {
      expect(row.fingerprint_hash).toBe(hash);
      expect(row.fingerprint_version).toBe("v1");
      expect(row.risk_level).toBe("Low");
      expect(row.trust_score).toBeGreaterThanOrEqual(75);
      expect(row.positive_reasons.length).toBeGreaterThan(3);
      expect(row.risk_explanation).toContain("/100");
      expect(row.raw_payload.cores).toBe(8);
      expect(row.normalized_signals.cores).toBe(8);
    }
    expect(observations[1].negative_reasons.join(" ")).toContain("rapid");
    const different = await collect(
      request,
      await grantFor(request, a.slug),
      {
        ...concurrentDevice,
        webdriver: true,
        cores: 4,
        screenWidth: 0,
        webgl: "SwiftShader",
        platform: "Win32",
      },
      ip1,
    );
    expect(different.status()).toBe(200);
    const [distinct] =
      await db`SELECT * FROM smartlink_clicks WHERE smartlink_id=${a.id} AND fingerprint_hash<>${hash}`;
    expect(distinct.duplicate_device).toBe(false);
    expect(distinct.fingerprint_v2_hash).not.toBe(v2Hash);
    expect(distinct.fingerprint_v2_duplicate_candidate).toBe(false);
    expect(distinct.trust_score).toBeLessThan(observations[0].trust_score);
    expect(distinct.negative_reasons.join(" ")).toContain("Automation");
    expect(["High", "Critical"]).toContain(distinct.risk_level);
    const selected = await request.get(
      "/api/admin/export?format=json&smartlink=" +
        a.id +
        "&risk=" +
        distinct.risk_level,
    );
    expect(await selected.json()).toEqual([
      expect.objectContaining({ id: distinct.id }),
    ]);
    await page.goto("/admin/devices");
    await page.getByLabel("Search devices").fill(hash.slice(0, 12));
    await page
      .getByRole("combobox", { name: "Smartlink", exact: true })
      .selectOption(a.id);
    await page.getByLabel("Latest risk").selectOption(distinct.risk_level);
    await page.getByLabel("Visit history").selectOption("returning");
    await page.getByLabel("Sort by").selectOption("visits");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/sort=visits/);
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await page.getByTitle(groupId).click();
    await expect(page.getByRole("heading", { name: "Device detail" })).toBeVisible();
    for (const value of [ip1, ip2, a.name, b.name])
      await expect(page.getByText(value, { exact: true }).first()).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Visit history" }).locator("tbody tr"),
    ).toHaveCount(3);
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL! });
    await page.getByRole("button", { name: "Copy group key", exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(groupId);
    const path = "/api/admin/devices/" + groupId;
    expect((await request.delete(path, { headers: same })).status()).toBe(400);
    expect(
      (
        await request.delete(path, {
          headers: same,
          data: { confirm: distinct.fingerprint_hash },
        })
      ).status(),
    ).toBe(400);
    page.once("dialog", (d) => d.dismiss());
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    expect(
      await db`SELECT id FROM smartlink_clicks WHERE fingerprint_hash=${hash}`,
    ).toHaveLength(2);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/devices$/);
    expect(
      await db`SELECT id FROM smartlink_clicks WHERE fingerprint_hash=${hash}`,
    ).toHaveLength(0);
    expect(
      await db`SELECT id FROM smartlink_clicks WHERE id=${distinct.id}`,
    ).toHaveLength(0);
  } finally {
    for (const l of [a, b])
      await request.delete("/api/admin/smartlinks/" + l.id, {
        headers: same,
        data: { confirm: l.id },
      });
  }
});
test("public collection throttling protects each verified IP independently", async ({
  request,
}) => {
  const db = sql(),
    link = await newLink(request),
    ip = "203.0.113.7";
  try {
    const grant = await grantFor(request, link.slug);
    const window = Math.floor(Date.now() / 60000) * 60000;
    for (const at of [window, window + 60000]) {
      const key = createHmac("sha256", process.env.SMARTLINK_TEST_RATE_LIMIT_SECRET!)
        .update(`${at}:collect:${ip}`)
        .digest("hex");
      await db`INSERT INTO rate_limit_buckets(bucket_key_hash,window_start,request_count,expires_at) VALUES (${key},${new Date(at).toISOString()},60,now()+interval '3 minutes')`;
    }
    expect((await collect(request, grant, device, ip)).status()).toBe(429);
    expect((await collect(request, grant, device, "203.0.113.8")).status()).toBe(200);
  } finally {
    await request.delete("/api/admin/smartlinks/" + link.id, {
      headers: same,
      data: { confirm: link.id },
    });
  }
});

test("editing the link invalidates existing choices before another destination is used", async ({
  request,
}) => {
  const link = await newLink(request),
    db = sql();
  try {
    const token = await opening(request, link.slug),
      grant = await grantFor(request, link.slug);
    const change = await request.patch("/api/admin/smartlinks/" + link.id, {
      headers: same,
      data: {
        name: link.name,
        destination_url: destination + "#new",
        fallback_url: fallback,
        status: "active",
      },
    });
    expect(change.status()).toBe(204);
    expect(
      (
        await request.post("/api/consent", {
          headers: same,
          data: { decision: "accept", opening: token },
        })
      ).status(),
    ).toBe(409);
    expect((await collect(request, grant, device)).status()).toBe(409);
    expect(
      await db`SELECT id FROM smartlink_clicks WHERE smartlink_id=${link.id}`,
    ).toHaveLength(0);
    expect(
      await (await collect(request, await grantFor(request, link.slug), device)).json(),
    ).toEqual({ redirect: destination + "#new" });
  } finally {
    await request.delete("/api/admin/smartlinks/" + link.id, {
      headers: same,
      data: { confirm: link.id },
    });
  }
});
test("production session cookie includes Secure, HttpOnly and Strict", async ({
  playwright,
}) => {
  const context = await playwright.request.newContext({
    baseURL: simulatedEdge,
    storageState: { cookies: [], origins: [] },
  });
  try {
    const response = await context.post("/api/admin/login", {
      headers: { Origin: simulatedEdge, "x-vercel-forwarded-for": "203.0.113.81" },
      data: {
        email: "secure-owner@example.test",
        password: process.env.SMARTLINK_TEST_ADMIN_PASSWORD,
        website: "",
      },
    });
    expect(response.status()).toBe(200);
    for (const attr of ["Secure", "HttpOnly", "SameSite=strict"])
      expect(response.headers()["set-cookie"].toLowerCase()).toContain(
        attr.toLowerCase(),
      );
  } finally {
    await context.dispose();
  }
});
test("device and visit history pagination cover all retained observations", async ({
  page,
  request,
}) => {
  const link = await newLink(request),
    db = sql();
  try {
    // Bulk setup exercises both page boundaries with a single bounded fixture insert.
    const hash = "e".repeat(64);
    await db`INSERT INTO smartlink_clicks(smartlink_id,click_reference,consent_status,consented_at,notice_revision,consent_notice,clicked_at,expires_at,fingerprint_hash,fingerprint_version,duplicate_device,trust_score,risk_level,trust_score_version,trust_evidence_categories)
  SELECT ${link.id}::uuid,gen_random_uuid(),'accepted',now(),1,'Test notice',now()-i*interval '1 second',now()+interval '1 day',CASE WHEN i<=31 THEN ${hash} ELSE lpad(to_hex(i),64,'0') END,'v1',i<31,80,'Low','trust-v2.0','["device_consistency"]'::jsonb FROM generate_series(1,61) i`;
    await page.goto("/admin/devices?smartlink=" + link.id + "&sort=visits");
    await expect(page.locator("tbody tr")).toHaveCount(30);
    await expect(page.locator("tbody tr").first().getByTitle(hash)).toBeVisible();
    await page.getByRole("link", { name: "Next", exact: true }).click();
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await page.goto("/admin/devices/" + hash);
    await expect(page.locator("tbody tr")).toHaveCount(30);
    await page.getByRole("link", { name: "Next", exact: true }).click();
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await page.getByRole("link", { name: "Previous", exact: true }).click();
    await expect(page.locator("tbody tr")).toHaveCount(30);
  } finally {
    await request.delete("/api/admin/smartlinks/" + link.id, {
      headers: same,
      data: { confirm: link.id },
    });
  }
});
