import type { DeepUaSignals } from "./deep-ua-parser";

export type EvidenceGrade = "verified" | "derived" | "candidate" | "empty";
export type CatalogEvidence = {
  source_url: string | null;
  source_date: string | null;
  grade: EvidenceGrade;
  note: string | null;
};
export type CatalogSectionKey =
  | "device_identity"
  | "hardware"
  | "display"
  | "software"
  | "browser_ua"
  | "social_in_app_ua"
  | "proof";

export const catalogSections = [
  {
    key: "device_identity",
    title: "Device identity",
    fields: [
      ["brand", "Brand"],
      ["device_name", "Device name"],
      ["model_code", "Model code (exact UA token)"],
      ["codename", "Codename"],
      ["release_date", "Release date"],
      ["markets_regions", "Markets / regions sold"],
    ],
  },
  {
    key: "hardware",
    title: "Hardware",
    fields: [
      ["chipset", "Chipset (SoC)"],
      ["cpu_cores", "CPU cores"],
      ["gpu", "GPU"],
      ["ram_options", "RAM options"],
      ["storage_options", "Storage options"],
    ],
  },
  {
    key: "display",
    title: "Display",
    fields: [
      ["screen_resolution_px", "Estimated physical screen width × height (px)"],
      ["ppi", "PPI"],
      ["dpr", "DPR"],
      ["logical_dpi", "Logical DPI / density estimate"],
    ],
  },
  {
    key: "software",
    title: "Software",
    fields: [
      ["android_versions_supported", "Android versions supported (launch → latest)"],
      ["build_ids_per_version", "Build IDs per Android version"],
      ["firmware_pda_version", "Firmware / PDA / HyperOS / ColorOS"],
      ["security_patch_level", "Security patch level"],
      ["sku_csc_region_code", "SKU / CSC / regional variant code"],
    ],
  },
  {
    key: "browser_ua",
    title: "Browser UA needs",
    fields: [
      ["chrome_version_pairing", "Chrome version pairing"],
      ["webview_version", "WebView version"],
      ["client_hints", "Client Hints"],
    ],
  },
  {
    key: "social_in_app_ua",
    title: "Social in-app UA needs",
    fields: [
      ["app_token_format", "App token format"],
      ["app_version_build_pairing", "App version + build pairing"],
      ["vendor_chipset_token", "Vendor / chipset token"],
      ["webview_marker_by_app", "; wv marker per app"],
    ],
  },
] as const;

export const catalogDataFields = catalogSections.flatMap((section) =>
  section.fields.map((field) => field[0]),
) as string[];

export const catalogProofFields = [
  ["field_evidence", "Source URL + date per field"],
  ["evidence_grade_per_field", "Evidence grade per field"],
  ["capture_session_binding", "Capture session binding (strict same-device tier)"],
] as const;

export const catalogAllFieldCount =
  catalogDataFields.length + catalogProofFields.length;
export const catalogSectionKeys = [
  ...catalogSections.map((section) => section.key),
  "proof",
] as const;

export type CatalogObservation = {
  values: Record<string, unknown>;
  field_evidence: Record<string, CatalogEvidence>;
  evidence_grade_per_field: Record<string, EvidenceGrade>;
  capture_session_binding: {
    strict_tier: true;
    binding_method: "retained_click_id_plus_fingerprint_v1";
    note: string;
  };
};

function brandFromModelCode(modelCode: string | null): string | null {
  if (!modelCode) return null;
  if (/^SM-/i.test(modelCode)) return "Samsung";
  if (/^XT\d/i.test(modelCode)) return "Motorola";
  if (/^RMX\d/i.test(modelCode)) return "realme";
  return null;
}

export function buildCatalogObservation(
  deep: DeepUaSignals,
  capturedAt: Date = new Date(),
): CatalogObservation {
  const values: Record<string, unknown> = {
    brand: null,
    device_name: null,
    model_code: deep.modelCode,
    codename: null,
    release_date: null,
    markets_regions: null,
    chipset: deep.chipsetToken,
    cpu_cores:
      deep.logicalCpuCores !== null &&
      deep.logicalCpuCores > 0 &&
      deep.logicalCpuCores <= 512
        ? deep.logicalCpuCores
        : null,
    gpu: deep.gpuRenderer,
    ram_options:
      deep.memoryGiB !== null && deep.memoryGiB > 0 ? [deep.memoryGiB] : null,
    storage_options: null,
    screen_resolution_px:
      deep.estimatedPhysicalWidthPx !== null &&
      deep.estimatedPhysicalHeightPx !== null
        ? {
            width: deep.estimatedPhysicalWidthPx,
            height: deep.estimatedPhysicalHeightPx,
            estimate: true,
          }
        : null,
    ppi: null,
    dpr: deep.dpr,
    logical_dpi: deep.logicalDpi,
    android_versions_supported: null,
    build_ids_per_version:
      deep.androidVersion && deep.buildId
        ? { [deep.androidVersion]: [deep.buildId] }
        : {},
    firmware_pda_version: deep.firmwarePdaVersion,
    security_patch_level: deep.securityPatchLevel,
    sku_csc_region_code: deep.skuCscRegionCode,
    chrome_version_pairing:
      deep.androidVersion && deep.chromeVersion
        ? { [deep.androidVersion]: [deep.chromeVersion] }
        : null,
    webview_version: deep.webviewVersion,
    client_hints:
      deep.clientHints.platform ||
      deep.clientHints.platformVersion ||
      deep.clientHints.model ||
      deep.clientHints.brands.length ||
      deep.clientHints.fullVersionList.length
        ? deep.clientHints
        : {},
    app_token_format: deep.appTokenFormat,
    app_version_build_pairing:
      deep.appName && deep.appVersion && deep.appBuildCode
        ? {
            [deep.appName]: [
              { version: deep.appVersion, build: deep.appBuildCode },
            ],
          }
        : null,
    vendor_chipset_token: deep.vendorChipsetToken,
    webview_marker_by_app:
      deep.appName && deep.webviewMarker !== null
        ? { [deep.appName]: [deep.webviewMarker] }
        : {},
    model_suffix: deep.modelSuffix,
    security_patch_month: deep.securityPatchLevel
      ? deep.securityPatchLevel.slice(0, 7)
      : null,
  };

  values.brand = brandFromModelCode(deep.modelCode);

  const grades: Record<string, EvidenceGrade> = Object.fromEntries(
    catalogDataFields.map((field) => [field, "empty"]),
  ) as Record<string, EvidenceGrade>;
  const notes: Record<string, string> = {};
  const hasValue = (value: unknown) => {
    if (value === null || value === undefined || value === "") return false;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "object") return Object.keys(value).length > 0;
    return true;
  };
  const setGrade = (field: string, grade: EvidenceGrade, note: string) => {
    if (hasValue(values[field])) {
      grades[field] = grade;
      notes[field] = note;
    }
  };

  setGrade(
    "brand",
    "derived",
    "Manufacturer inferred from a recognized model-code prefix.",
  );
  setGrade(
    "model_code",
    deep.modelCodeSource === "user_agent" ? "verified" : "candidate",
    deep.modelCodeSource === "user_agent"
      ? "Exact model-code token observed in this consented User-Agent."
      : "Model-code-like value observed only in Client Hints; not eligible for automatic catalog insertion.",
  );
  setGrade(
    "cpu_cores",
    "candidate",
    "navigator.hardwareConcurrency is a browser-reported logical-processor hint, not a verified physical core count.",
  );
  setGrade(
    "chipset",
    "candidate",
    "Vendor/app-supplied chipset token observed in the User-Agent; requires source corroboration.",
  );
  setGrade(
    "gpu",
    "candidate",
    "Browser WebGL renderer string; may be masked or translated by the browser.",
  );
  setGrade(
    "ram_options",
    "candidate",
    "navigator.deviceMemory is a coarse browser-reported bucket, not a verified installed-RAM specification.",
  );
  setGrade(
    "screen_resolution_px",
    "derived",
    "Estimated from reported CSS screen dimensions multiplied by DPR; not a manufacturer-confirmed physical panel resolution.",
  );
  setGrade(
    "dpr",
    "verified",
    "window.devicePixelRatio observed in the same capture.",
  );
  setGrade(
    "logical_dpi",
    "derived",
    "Calculated as DPR × 160; density estimate, not a manufacturer specification.",
  );
  setGrade(
    "build_ids_per_version",
    "verified",
    "Build/ token and Android version observed together in the same User-Agent.",
  );
  setGrade(
    "firmware_pda_version",
    "verified",
    "Explicit PDA/firmware, HyperOS/ColorOS/MIUI/OxygenOS token, or model-matched Samsung firmware-style Build token observed in the User-Agent.",
  );
  setGrade(
    "security_patch_level",
    "verified",
    "Explicit security patch date token observed in the User-Agent.",
  );
  setGrade(
    "sku_csc_region_code",
    "verified",
    "Explicit SKU/CSC/region token observed in the User-Agent.",
  );
  setGrade(
    "chrome_version_pairing",
    "verified",
    "Chrome token and Android version observed together in the same User-Agent.",
  );
  setGrade(
    "webview_version",
    "verified",
    "Android WebView Client Hint, or Chrome version paired with the ; wv marker.",
  );
  setGrade(
    "client_hints",
    "verified",
    "Client Hint values observed in the same request.",
  );
  setGrade(
    "app_token_format",
    "verified",
    "App token sequence observed in the same User-Agent.",
  );
  setGrade(
    "app_version_build_pairing",
    "verified",
    "App version and app build token observed together; no cross-capture pairing.",
  );
  setGrade(
    "vendor_chipset_token",
    "verified",
    "Explicit vendor/chipset token observed in the same User-Agent.",
  );
  setGrade(
    "webview_marker_by_app",
    "verified",
    "The ; wv marker was checked for the identified app in the same User-Agent.",
  );

  const capturedAtIso = capturedAt.toISOString();
  const field_evidence: Record<string, CatalogEvidence> = {};
  for (const field of catalogDataFields) {
    const grade = grades[field];
    field_evidence[field] = {
      source_url: null,
      source_date: grade === "empty" ? null : capturedAtIso,
      grade,
      note:
        notes[field] ??
        (grade === "empty"
          ? "No reliable value has been observed or sourced. Intentionally left empty."
          : null),
    };
  }

  return {
    values,
    field_evidence,
    evidence_grade_per_field: grades,
    capture_session_binding: {
      strict_tier: true,
      binding_method: "retained_click_id_plus_fingerprint_v1",
      note:
        "Session bindings reference retained consented click rows; bindings expire when their source click is deleted.",
    },
  };
}
