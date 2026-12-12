import type { ClientHints, ClientHintBrand } from "./collection-types";
function parseBrands(value: string | null): ClientHintBrand[] {
  if (!value) return [];
  return [...value.matchAll(/"([^"]{1,64})"\s*;\s*v="([^"]{1,32})"/g)]
    .slice(0, 12)
    .map((m) => ({ brand: m[1], version: m[2] }));
}
const stringHeaders = {
  platform: "platform",
  platformVersion: "platform-version",
  model: "model",
  architecture: "arch",
  bitness: "bitness",
} as const;
const boolHeaders = { mobile: "mobile", wow64: "wow64" } as const;
export function mergeClientHints(payload: ClientHints | null, headers: Headers) {
  const hints: ClientHints = {
    formFactors: [],
    brands: [],
    fullVersionList: [],
    mobile: null,
    wow64: null,
    platform: null,
    platformVersion: null,
    model: null,
    architecture: null,
    bitness: null,
  };
  const sources: Partial<Record<keyof ClientHints, string>> = {};
  const headerForms = [
    ...(headers.get("sec-ch-ua-form-factors") ?? "").matchAll(/"([a-zA-Z -]{1,32})"/g),
  ]
    .slice(0, 8)
    .map((m) => m[1]);
  hints.formFactors = headerForms.length ? headerForms : (payload?.formFactors ?? []);
  if (hints.formFactors.length)
    sources.formFactors = headerForms.length
      ? "sec-ch-ua-form-factors"
      : "navigator.userAgentData.formFactors";
  for (const key of ["brands", "fullVersionList"] as const) {
    const header = key === "brands" ? "sec-ch-ua" : "sec-ch-ua-full-version-list";
    const list = parseBrands(headers.get(header));
    hints[key] = list.length ? list : (payload?.[key] ?? []);
    if (hints[key].length)
      sources[key] = list.length ? header : `navigator.userAgentData.${key}`;
  }
  for (const key of Object.keys(stringHeaders) as (keyof typeof stringHeaders)[]) {
    const header = `sec-ch-ua-${stringHeaders[key]}`;
    const value = headers.get(header)?.replace(/^"|"$/g, "").trim();
    const fromHeader = value && value.length <= 160 ? value : null;
    hints[key] = fromHeader ?? payload?.[key] ?? null;
    if (hints[key] !== null)
      sources[key] = fromHeader ? header : `navigator.userAgentData.${key}`;
  }
  for (const key of Object.keys(boolHeaders) as (keyof typeof boolHeaders)[]) {
    const header = `sec-ch-ua-${boolHeaders[key]}`,
      raw = headers.get(header);
    const value = raw === "?1" ? true : raw === "?0" ? false : null;
    hints[key] = value ?? payload?.[key] ?? null;
    if (hints[key] !== null)
      sources[key] = value !== null ? header : `navigator.userAgentData.${key}`;
  }
  return { hints, sources };
}
