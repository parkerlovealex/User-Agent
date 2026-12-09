export function isPublicPagePath(path: string): boolean {
  return [
    "/",
    "/privacy",
    "/tools/ip-lookup",
    "/tools/dns-lookup",
    "/tools/subnet-calculator",
    "/tools/privacy-webrtc",
  ].includes(path);
}
