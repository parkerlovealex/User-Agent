import type { ClientHintBrand, ClientHints } from "./collection-types";

type UserAgentData = {
  brands?: ClientHintBrand[];
  mobile?: boolean;
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>>;
};

function validBrands(value: unknown): ClientHintBrand[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (
      typeof item === "object" &&
      item !== null &&
      "brand" in item &&
      "version" in item &&
      typeof item.brand === "string" &&
      typeof item.version === "string"
    ) {
      return [{ brand: item.brand, version: item.version }];
    }
    return [];
  });
}

export function boundedProbe<T>(
  probe: () => Promise<T | undefined>,
  timeoutMs = 650,
): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    Promise.resolve()
      .then(probe)
      .then(
        (value) => resolve(value ?? null),
        () => resolve(null),
      )
      .finally(() => clearTimeout(timer));
  });
}

export async function readBrowserClientHints(): Promise<ClientHints | null> {
  const browser = navigator as Navigator & { userAgentData?: UserAgentData };
  const data = browser.userAgentData;
  if (!data) return null;

  let highEntropy: Record<string, unknown> = {};
  try {
    highEntropy =
      (await boundedProbe(async () =>
        data.getHighEntropyValues?.([
          "architecture",
          "bitness",
          "model",
          "platformVersion",
          "fullVersionList",
          "wow64",
          "formFactors",
        ]),
      )) ?? {};
  } catch {
    highEntropy = {};
  }

  return {
    formFactors: Array.isArray(highEntropy.formFactors)
      ? highEntropy.formFactors.filter((v): v is string => typeof v === "string")
      : [],
    brands: validBrands(data.brands),
    fullVersionList: validBrands(highEntropy.fullVersionList),
    mobile: typeof data.mobile === "boolean" ? data.mobile : null,
    platform: data.platform ?? null,
    architecture:
      typeof highEntropy.architecture === "string" ? highEntropy.architecture : null,
    bitness: typeof highEntropy.bitness === "string" ? highEntropy.bitness : null,
    model: typeof highEntropy.model === "string" ? highEntropy.model : null,
    platformVersion:
      typeof highEntropy.platformVersion === "string"
        ? highEntropy.platformVersion
        : null,
    wow64: typeof highEntropy.wow64 === "boolean" ? highEntropy.wow64 : null,
  };
}
