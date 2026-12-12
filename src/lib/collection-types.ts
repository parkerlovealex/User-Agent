export type ClientHintBrand = {
  brand: string;
  version: string;
};

export type ClientHints = {
  formFactors: string[];
  brands: ClientHintBrand[];
  fullVersionList: ClientHintBrand[];
  mobile: boolean | null;
  platform: string | null;
  architecture: string | null;
  bitness: string | null;
  model: string | null;
  platformVersion: string | null;
  wow64: boolean | null;
};
