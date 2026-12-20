export type RedirectRuleCore = {
  id: string;
  position: number;
  deviceType: string | null;
  os: string | null;
  country: string | null;
  language: string | null;
  destinationUrl: string;
};
export type RedirectContextCore = {
  deviceType: "mobile" | "tablet" | "desktop";
  os: "android" | "ios" | "windows" | "macos" | "linux" | "other";
  country: string;
  language: string;
};
export function matchRedirectRule(
  rules: RedirectRuleCore[],
  context: RedirectContextCore,
): {
  rule: RedirectRuleCore | null;
  destinationUrl: string | null;
  reason: string;
};
