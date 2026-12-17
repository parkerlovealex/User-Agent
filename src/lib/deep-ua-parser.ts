import type { Observations } from "./collection-validation";
import type { ClientHints } from "./collection-types";
import { detectClient } from "./user-agent-detection";

export type DeepUaSignals = {
  modelCode: string | null;
  modelCodeSource: "user_agent" | "client_hint" | null;
  modelSuffix: string | null;
  buildId: string | null;
  firmwarePdaVersion: string | null;
  securityPatchLevel: string | null;
  skuCscRegionCode: string | null;
  androidVersion: string | null;
  chromeVersion: string | null;
  webviewVersion: string | null;
  webviewMarker: boolean | null;
  appName: string | null;
  appVersion: string | null;
  appTokenFormat: string | null;
  appBuildCode: string | null;
  appTrailingCode: string | null;
  chipsetToken: string | null;
  vendorChipsetToken: string | null;
  clientHints: ClientHints;
  screenWidthCssPx: number | null;
  screenHeightCssPx: number | null;
  dpr: number | null;
  estimatedPhysicalWidthPx: number | null;
  estimatedPhysicalHeightPx: number | null;
  logicalDpi: number | null;
  logicalCpuCores: number | null;
  memoryGiB: number | null;
  gpuRenderer: string | null;
};

function firstMatch(value: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const match = pattern.exec(value);
    if (match?.[1]) return match[1];
  }
  return null;
}

function validModelCode(value: string | null | undefined): string | null {
  if (!value) return null;
  const candidate = value.trim();
  const match = firstMatch(candidate, [
    /\b(SM-[A-Z0-9]{4,16})\b/i,
    /\b(XT\d{4,8}(?:-\d+)?|CPH\d{4,8}|RMX\d{4,8}|V\d{4,8})\b/i,
    /\b(\d{4,5}[A-Z]{2,6}\d{0,3})\b/i,
    /\b([A-Z]\d[A-Z0-9]{3,7})\b/i,
  ]);
  return match?.toUpperCase() ?? null;
}

function tokenValue(ua: string, names: string[]): string | null {
  const escaped = names.join("|");
  return firstMatch(
    ua,
    [new RegExp(`\\b(?:${escaped})[/:=]([A-Za-z0-9._+-]{2,100})`, "i")],
  );
}

function tokenPairs(ua: string, names: string[]): string[] {
  const expression = new RegExp(
    `\\b(${names.join("|")})[/:=]([A-Za-z0-9._+-]{2,100})`,
    "gi",
  );
  return Array.from(ua.matchAll(expression))
    .slice(0, 4)
    .map((match) => `${match[1].toUpperCase()}/${match[2]}`);
}

function knownAppTokens(ua: string): string[] {
  const tokens: string[] = [];
  const expression =
    /\b(FBAN|FBAV|FBBV|FBPN|FBLC|FBCR|FBDV|FBMD|FBMF|FBBD|FBOP|FBCA|IABMV|WA4A|Manufacturer|Vendor|Chipset|Hardware)\/([^;\]\s)]+)/gi;
  for (const match of ua.matchAll(expression)) {
    tokens.push(`${match[1].toUpperCase()}/${match[2]}`);
  }
  return tokens.slice(0, 16);
}

export function parseDeepUserAgent(
  headers: Headers,
  data: Observations,
): DeepUaSignals {
  const detected = detectClient(headers, data);
  const ua = headers.get("user-agent") ?? data.ua ?? "";
  const modelFromDetection =
    typeof detected.fields.device_model.value === "string"
      ? detected.fields.device_model.value
      : null;
  const explicitDevice = tokenValue(ua, ["FBDV"]);
  const uaModelCode = validModelCode(explicitDevice) ?? validModelCode(ua);
  const hintModelCode =
    validModelCode(detected.hints.model) ?? validModelCode(modelFromDetection);
  const modelCode = uaModelCode ?? hintModelCode;
  const modelCodeSource = uaModelCode
    ? "user_agent"
    : hintModelCode
      ? "client_hint"
      : null;

  const buildId = tokenValue(ua, ["Build"]);
  const androidVersion =
    detected.fields.operating_system.value === "Android" &&
    typeof detected.fields.operating_system_version.value === "string"
      ? detected.fields.operating_system_version.value
      : detected.hints.platform?.toLowerCase() === "android"
        ? detected.hints.platformVersion ?? null
        : null;

  const chromeVersion = firstMatch(ua, [
    /\bChrome\/([\d.]+)/i,
    /\bChromium\/([\d.]+)/i,
  ]);
  const webviewMarker = /;\s*wv\)/i.test(ua);
  const webviewBrand = detected.hints.fullVersionList.find(
    (brand) => brand.brand === "Android WebView",
  );
  const webviewVersion =
    webviewBrand?.version ?? (webviewMarker ? chromeVersion : null);

  const firmwarePlatformMatch = ua.match(
    /\b(HyperOS|MIUI|ColorOS|OxygenOS)\s*[/:= ]\s*([A-Za-z0-9._+-]{2,100})/i,
  );
  let firmwarePdaVersion =
    tokenValue(ua, ["PDA", "AP", "FW", "Firmware"]) ??
    (firmwarePlatformMatch
      ? `${firmwarePlatformMatch[1]}/${firmwarePlatformMatch[2]}`
      : null);
  if (
    !firmwarePdaVersion &&
    buildId &&
    modelCode?.startsWith("SM-") &&
    /^[A-Z0-9]{10,20}$/i.test(buildId) &&
    buildId.toUpperCase().startsWith(modelCode.slice(3).toUpperCase())
  ) {
    // Some Samsung UA variants put a PDA-like firmware token in Build/.
    // AOSP-style dotted Build IDs are deliberately not treated as firmware.
    firmwarePdaVersion = buildId;
  }

  const patchCandidate = firstMatch(ua, [
    /\b(?:SecurityPatch|Security-Patch|PatchLevel)[/:= ](\d{4}-\d{2}-\d{2})\b/i,
  ]);
  const securityPatchLevel =
    patchCandidate &&
    !Number.isNaN(Date.parse(`${patchCandidate}T00:00:00Z`)) &&
    new Date(`${patchCandidate}T00:00:00Z`).toISOString().slice(0, 10) ===
      patchCandidate
      ? patchCandidate
      : null;
  const skuCscRegionCode =
    tokenValue(ua, ["CSC", "SKU", "Region", "RegionalCode"]) ??
    firstMatch(ua, [/\bCSC([A-Z]{3})\b/i]);

  const appName =
    typeof detected.fields.application_name.value === "string"
      ? detected.fields.application_name.value
      : null;
  const appVersion =
    typeof detected.fields.application_version.value === "string"
      ? detected.fields.application_version.value
      : null;
  const appTokens = knownAppTokens(ua);
  const appBuildCode = tokenValue(ua, ["FBBV", "IABMV"]);
  const appTrailingCode =
    appBuildCode ??
    tokenValue(ua, ["FBOP", "FBCA", "FBCR", "FBLC"]);
  const chipsetToken = tokenValue(ua, ["Chipset"]);
  const vendorChipsetToken = tokenPairs(ua, [
    "FBMF",
    "FBBD",
    "Manufacturer",
    "Vendor",
    "Chipset",
    "Hardware",
  ]).join(";").slice(0, 100) || null;
  const appTokenParts = [
    ...(appName ? [`${appName}${appVersion ? `/${appVersion}` : ""}`] : []),
    ...appTokens,
  ];
  const appTokenFormat =
    appTokenParts.length > 0 ? appTokenParts.join(";").slice(0, 1000) : null;

  const screenWidthCssPx = data.screenWidth;
  const screenHeightCssPx = data.screenHeight;
  const dpr = data.dpr;
  const estimatedPhysicalWidthPx =
    screenWidthCssPx !== null && screenWidthCssPx > 0 && dpr !== null && dpr > 0
      ? Math.round(screenWidthCssPx * dpr)
      : null;
  const estimatedPhysicalHeightPx =
    screenHeightCssPx !== null &&
    screenHeightCssPx > 0 &&
    dpr !== null &&
    dpr > 0
      ? Math.round(screenHeightCssPx * dpr)
      : null;
  const logicalDpi =
    dpr !== null && dpr > 0 && dpr * 160 <= 2000
      ? Math.round(dpr * 160 * 100) / 100
      : null;

  return {
    modelCode,
    modelCodeSource,
    modelSuffix:
      modelCode?.match(/^SM-[A-Z0-9]+([A-Z])$/i)?.[1]?.toUpperCase() ?? null,
    buildId,
    firmwarePdaVersion,
    securityPatchLevel,
    skuCscRegionCode: skuCscRegionCode?.slice(0, 80) ?? null,
    androidVersion,
    chromeVersion,
    webviewVersion,
    webviewMarker: appName ? webviewMarker : null,
    appName,
    appVersion,
    appTokenFormat,
    appBuildCode,
    appTrailingCode,
    chipsetToken,
    vendorChipsetToken,
    clientHints: detected.hints,
    screenWidthCssPx,
    screenHeightCssPx,
    dpr,
    estimatedPhysicalWidthPx,
    estimatedPhysicalHeightPx,
    logicalDpi,
    logicalCpuCores: data.cores,
    memoryGiB: data.memory,
    gpuRenderer: data.webgl ?? null,
  };
}
