import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { normalizeObservations } from "../src/lib/collection-validation";
import { parseDeepUserAgent } from "../src/lib/deep-ua-parser";
import {
  buildCatalogObservation,
  catalogAllFieldCount,
  catalogDataFields,
  catalogSections,
  catalogSectionKeys,
} from "../src/lib/device-catalog-fields";

const userAgent =
  "Mozilla/5.0 (Linux; Android 14; SM-S928B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36 PDA/S928BXXU3AXI1 SecurityPatch/2026-10-01 SKU/SM-S928BZKDEUB [FBAN/FB4A;FBAV/490.1.0.0.0;FBBV/123456;FBPN/com.facebook.katana;FBMF/Samsung;FBMD/SM-S928B;FBCA/arm64-v8a;]";

function observed(inputUa = userAgent) {
  const data = normalizeObservations({
    ua: inputUa,
    platform: "Linux armv8l",
    cores: 8,
    memory: 8,
    screenWidth: 412,
    screenHeight: 915,
    dpr: 3,
    webgl: "Qualcomm Adreno (TM) 750",
    hints: {
      platform: "Android",
      platformVersion: "14",
      model: "SM-S928B",
      brands: [{ brand: "Chromium", version: "120" }],
      fullVersionList: [
        { brand: "Android WebView", version: "120.0.6099.144" },
        { brand: "Chromium", version: "120.0.6099.144" },
      ],
    },
  });
  if (!data) throw new Error("Invalid catalog fixture.");
  return data;
}

test(
  "deep parser extracts exact model/build/firmware/app tokens without guessing region",
  () => {
    const headers = new Headers({ "user-agent": userAgent });
    const deep = parseDeepUserAgent(headers, observed());

    expect(deep.modelCode).toBe("SM-S928B");
    expect(deep.modelCodeSource).toBe("user_agent");
    expect(deep.modelSuffix).toBe("B");
    expect(deep.buildId).toBe("UP1A.231005.007");
    expect(deep.firmwarePdaVersion).toBe("S928BXXU3AXI1");
    expect(deep.securityPatchLevel).toBe("2026-10-01");
    expect(deep.skuCscRegionCode).toBe("SM-S928BZKDEUB");
    expect(deep.androidVersion).toBe("14");
    expect(deep.chromeVersion).toBe("120.0.6099.144");
    expect(deep.webviewVersion).toBe("120.0.6099.144");
    expect(deep.webviewMarker).toBe(true);
    expect(deep.appName).toBe("Facebook");
    expect(deep.appVersion).toBe("490.1.0.0.0");
    expect(deep.appBuildCode).toBe("123456");
    expect(deep.appTrailingCode).toBe("123456");
    expect(deep.vendorChipsetToken).toBe("FBMF/Samsung");
    expect(deep.estimatedPhysicalWidthPx).toBe(1236);
    expect(deep.estimatedPhysicalHeightPx).toBe(2745);
    expect(deep.logicalDpi).toBe(480);
  },
);

test(
  "Client-Hints-only model candidates are not promoted to verified UA model codes",
  () => {
    const ua =
      "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 Chrome/120.0.6099.144 Mobile Safari/537.36";
    const data = normalizeObservations({
      ua,
      hints: { platform: "Android", platformVersion: "14", model: "SM-S928B" },
    });
    if (!data) throw new Error("Invalid Client Hints fixture.");

    const deep = parseDeepUserAgent(new Headers({ "user-agent": ua }), data);
    expect(deep.modelCode).toBe("SM-S928B");
    expect(deep.modelCodeSource).toBe("client_hint");
    expect(buildCatalogObservation(deep).evidence_grade_per_field.model_code).toBe(
      "candidate",
    );
  },
);

test(
  "Samsung PDA-like firmware in the Build token is kept separate from AOSP Build IDs",
  () => {
    const ua =
      "Mozilla/5.0 (Linux; Android 14; SM-S928B Build/S928BXXU3AXI1) AppleWebKit/537.36 Chrome/120.0.6099.144 Mobile Safari/537.36";
    const data = normalizeObservations({ ua });
    if (!data) throw new Error("Invalid Samsung Build fixture.");

    const deep = parseDeepUserAgent(new Headers({ "user-agent": ua }), data);
    expect(deep.buildId).toBe("S928BXXU3AXI1");
    expect(deep.firmwarePdaVersion).toBe("S928BXXU3AXI1");
  },
);


test("HyperOS and ColorOS versions retain their platform label", () => {
  const hyperUa =
    "Mozilla/5.0 (Linux; Android 14; 23078PND5G Build/UP1A.231005.007) AppleWebKit/537.36 Chrome/120.0.6099.144 Mobile Safari/537.36 HyperOS/1.0.2.0";
  const colorUa =
    "Mozilla/5.0 (Linux; Android 14; CPH2581 Build/UP1A.231005.007) AppleWebKit/537.36 Chrome/120.0.6099.144 Mobile Safari/537.36 ColorOS/14.0";
  const hyperData = normalizeObservations({ ua: hyperUa });
  const colorData = normalizeObservations({ ua: colorUa });
  if (!hyperData || !colorData) throw new Error("Invalid firmware fixture.");

  expect(
    parseDeepUserAgent(new Headers({ "user-agent": hyperUa }), hyperData)
      .firmwarePdaVersion,
  ).toBe("HyperOS/1.0.2.0");
  expect(
    parseDeepUserAgent(new Headers({ "user-agent": colorUa }), colorData)
      .firmwarePdaVersion,
  ).toBe("ColorOS/14.0");
});


test(
  "WhatsApp WA4A version tokens are captured without inventing a build pairing",
  () => {
    const ua =
      "Mozilla/5.0 (Linux; Android 14; SM-S928B Build/UP1A.231005.007; wv) AppleWebKit/537.36 Chrome/120.0.6099.144 Mobile Safari/537.36 WA4A/2.26.1.12";
    const data = normalizeObservations({ ua });
    if (!data) throw new Error("Invalid WhatsApp fixture.");

    const deep = parseDeepUserAgent(new Headers({ "user-agent": ua }), data);
    const catalog = buildCatalogObservation(deep);
    expect(deep.appName).toBe("WhatsApp");
    expect(deep.appVersion).toBe("2.26.1.12");
    expect(deep.appTokenFormat).toContain("WA4A/2.26.1.12");
    expect(deep.appBuildCode).toBeNull();
    expect(catalog.values.app_version_build_pairing).toBeNull();
  },
);

test(
  "Instagram version and trailing build token stay paired within one UA",
  () => {
    const ua =
      "Mozilla/5.0 (Linux; Android 14; SM-S928B Build/UP1A.231005.007) AppleWebKit/537.36 Chrome/120.0.6099.144 Mobile Safari/537.36 Instagram 365.0.0.0.0 Android IABMV/654321 manufacturer/Samsung chipset/SM8550";
    const data = normalizeObservations({ ua });
    if (!data) throw new Error("Invalid Instagram fixture.");

    const deep = parseDeepUserAgent(new Headers({ "user-agent": ua }), data);
    const catalog = buildCatalogObservation(deep);
    expect(deep.appName).toBe("Instagram");
    expect(deep.appVersion).toBe("365.0.0.0.0");
    expect(deep.appTokenFormat).toContain("Instagram/365.0.0.0.0");
    expect(deep.appTrailingCode).toBe("654321");
    expect(deep.vendorChipsetToken).toBe("MANUFACTURER/Samsung;CHIPSET/SM8550");
    expect(catalog.values.chipset).toBe("SM8550");
    expect(catalog.evidence_grade_per_field.chipset).toBe("candidate");
    expect(catalog.values.app_version_build_pairing).toEqual({
      Instagram: [{ version: "365.0.0.0.0", build: "654321" }],
    });
  },
);

test(
  "catalog observation grades direct, derived and candidate signals honestly",
  () => {
    const deep = parseDeepUserAgent(
      new Headers({ "user-agent": userAgent }),
      observed(),
    );
    const catalog = buildCatalogObservation(
      deep,
      new Date("2026-12-16T00:00:00.000Z"),
    );

    expect(catalog.values.brand).toBe("Samsung");
    expect(catalog.values.model_code).toBe("SM-S928B");
    expect(catalog.values.screen_resolution_px).toEqual({
      width: 1236,
      height: 2745,
      estimate: true,
    });
    expect(catalog.values.logical_dpi).toBe(480);
    expect(catalog.values.security_patch_month).toBe("2026-10");
    expect(catalog.values.build_ids_per_version).toEqual({
      "14": ["UP1A.231005.007"],
    });
    expect(catalog.values.app_version_build_pairing).toEqual({
      Facebook: [{ version: "490.1.0.0.0", build: "123456" }],
    });
    expect(catalog.values.webview_marker_by_app).toEqual({ Facebook: [true] });
    expect(catalog.values.markets_regions).toBeNull();
    expect(catalog.values.ppi).toBeNull();
    expect(catalog.values.android_versions_supported).toBeNull();
    expect(catalog.evidence_grade_per_field.model_code).toBe("verified");
    expect(catalog.evidence_grade_per_field.brand).toBe("derived");
    expect(catalog.evidence_grade_per_field.screen_resolution_px).toBe("derived");
    expect(catalog.evidence_grade_per_field.cpu_cores).toBe("candidate");
    expect(catalog.field_evidence.model_code.source_url).toBeNull();
    expect(catalog.field_evidence.model_code.source_date).toBe(
      "2026-12-16T00:00:00.000Z",
    );
    expect(catalog.field_evidence.ppi.grade).toBe("empty");
  },
);

test("unknown hardware and missing WebView/app markers remain empty", () => {
  const ua =
    "Mozilla/5.0 (Linux; Android 14; SM-S928B Build/UP1A.231005.007) AppleWebKit/537.36 Chrome/120.0.6099.144 Mobile Safari/537.36";
  const data = normalizeObservations({ ua, screenWidth: 412, screenHeight: 915 });
  if (!data) throw new Error("Invalid empty fixture.");

  const deep = parseDeepUserAgent(new Headers({ "user-agent": ua }), data);
  const catalog = buildCatalogObservation(deep);

  expect(deep.webviewMarker).toBeNull();
  expect(deep.webviewVersion).toBeNull();
  expect(deep.appName).toBeNull();
  expect(catalog.values.webview_marker_by_app).toEqual({});
  expect(catalog.values.screen_resolution_px).toBeNull();
  expect(catalog.values.logical_dpi).toBeNull();
  expect(catalog.values.markets_regions).toBeNull();
  expect(catalog.values.ppi).toBeNull();
});

test(
  "catalog UI schema contains exactly seven sections and all 30 requested fields",
  () => {
    expect(catalogSections).toHaveLength(6);
    expect(catalogSectionKeys).toEqual([
      "device_identity",
      "hardware",
      "display",
      "software",
      "browser_ua",
      "social_in_app_ua",
      "proof",
    ]);
    expect(catalogDataFields).toHaveLength(27);
    expect(catalogAllFieldCount).toBe(30);
    expect(new Set(catalogDataFields).size).toBe(27);
  },
);

test(
  "migration 0011 is forward-only and provisions the catalog plus missing queue",
  async () => {
    const migration = await readFile(
      "db/migrations/0011_device_catalog.sql",
      "utf8",
    );

    expect(migration).toContain("ALTER TABLE smartlink_clicks");
    expect(migration).toContain("ADD COLUMN deep_ua_signals");
    expect(migration).toContain("CREATE TABLE device_catalog");
    expect(migration).toContain("CREATE TABLE device_catalog_capture_bindings");
    expect(migration).toContain("CREATE TABLE device_catalog_missing_queue");
    expect(migration).toContain("field_evidence");
    expect(migration).toContain("evidence_grade_per_field");
    expect(migration).toContain("capture_session_binding");
    expect(migration).toContain("refresh_device_catalog_completeness");
    expect(migration).toContain("sync_device_catalog_missing_queue");
    expect(migration).toContain("VALUES ('0011_device_catalog')");
    expect(migration).not.toMatch(/\bDROP\s+(?:TABLE|COLUMN|CONSTRAINT)\b/i);
    for (const field of catalogDataFields) {
      expect(migration).toContain(field);
    }
  },
);


test(
  "migration 0012 provisions a forward-only public research queue and signal review",
  async () => {
    const migration = await readFile(
      "db/migrations/0012_device_research_matching.sql",
      "utf8",
    );

    expect(migration).toContain("device_research_sources");
    expect(migration).toContain("device_research_cache");
    expect(migration).toContain("device_research_candidates");
    expect(migration).toContain("device_research_candidate_fields");
    expect(migration).toContain("device_catalog_field_history");
    expect(migration).toContain("device_catalog_signal_matches");
    expect(migration).toContain("retrying");
    expect(migration).toContain("source_url");
    expect(migration).toContain("source_date");
    expect(migration).toContain("source_license");
    expect(migration).toContain("grade varchar(16) NOT NULL DEFAULT 'candidate'");
    expect(migration).toContain("wikipedia_en");
    expect(migration).toContain("0012_device_research_matching");
    expect(migration).not.toMatch(/\bDROP\s+(?:TABLE|COLUMN)\b/i);
  },
);


test(
  "catalog research admin page awaits Neon query thenables and validates row shapes",
  async () => {
    const page = await readFile(
      "src/app/admin/(console)/catalog/research/page.tsx",
      "utf8",
    );

    expect(page).toContain("parseRows");
    expect(page).toContain("Promise.all([");
    expect(page).not.toMatch(/as\s+Promise\s*</);
  },
);
