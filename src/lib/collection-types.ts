export type TrafficClass = "human" | "bot" | "link_preview" | "unknown";

export type DetectionSource =
  "client-hints" | "user-agent" | "combined" | "unavailable";

export type ClientHintBrand = {
  brand: string;
  version: string;
};

export type ClientHints = {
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

export type CollectionPayload = {
  eventId: string;
  path: string;
  referrer: string | null;
  language: string | null;
  timezone: string | null;
  screenWidth: number | null;
  screenHeight: number | null;
  clientHints: ClientHints | null;
};

export type DetectionSignal = {
  name: string | null;
  version: string | null;
  confidence: number;
  source: DetectionSource;
};

export type DeviceSignal = {
  type: string | null;
  vendor: string | null;
  model: string | null;
  confidence: number;
  source: DetectionSource;
};

export type TrafficSignal = {
  classification: TrafficClass;
  confidence: number;
  reason: string;
};

export type DetectionResult = {
  browser: DetectionSignal;
  os: DetectionSignal;
  device: DeviceSignal;
  inAppBrowser: DetectionSignal;
  traffic: TrafficSignal;
  confidence: {
    browser: number;
    os: number;
    device: number;
    inAppBrowser: number;
    traffic: number;
  };
};

export type IpIntelligence = {
  country: string | null;
  countryCode: string | null;
  region: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  isp: string | null;
  organization: string | null;
  asn: string | null;
  domain: string | null;
  proxy: boolean | null;
  vpn: boolean | null;
  tor: boolean | null;
  hosting: boolean | null;
  providerStatus: "available" | "unavailable" | "not_requested";
};

export type CheckerDiagnostics = {
  ipVersion: "IPv4" | "IPv6" | null;
  ipScope: "public" | "non-public" | "unknown";
  reverseDns: string[] | null;
  observedAt: string;
  ipTimezone: string | null;
  acceptLanguage: string | null;
  acceptEncoding: string | null;
  clientHints: ClientHints | null;
};

export type CollectionResponse = {
  recordingStatus?: "confirmed" | "unconfirmed";
  diagnostics?: CheckerDiagnostics;
  ipAddress: string | null;
  userAgent: string;
  language: string | null;
  timezone: string | null;
  screenWidth: number | null;
  screenHeight: number | null;
  browser: DetectionSignal;
  os: DetectionSignal;
  device: DeviceSignal;
  inAppBrowser: DetectionSignal;
  traffic: TrafficSignal;
  confidence: DetectionResult["confidence"];
  location: Pick<
    IpIntelligence,
    "country" | "countryCode" | "region" | "city" | "latitude" | "longitude"
  >;
  network: Pick<
    IpIntelligence,
    | "isp"
    | "organization"
    | "asn"
    | "domain"
    | "proxy"
    | "vpn"
    | "tor"
    | "hosting"
    | "providerStatus"
  >;
};
