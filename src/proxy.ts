import { NextResponse, type NextRequest } from "next/server";
import { isReservedRoute } from "@/lib/shortener-shared";

function createContentSecurityPolicy(nonce: string, publicChoice: boolean): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'nonce-${nonce}'`,
    publicChoice ? "img-src 'self' data: https://*.bash.ws" : "img-src 'self' data:",
    "font-src 'self'",
    publicChoice ? "connect-src 'self' https://bash.ws" : "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    publicChoice ? "form-action 'self' https: http:" : "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
  ];

  return directives.join("; ");
}

function isShortlinkPath(path: string) {
  const root = /^\/([A-Za-z0-9]{4,7})$/.exec(path);
  const legacy = /^\/s\/([A-Za-z0-9_-]{4,32})$/.exec(path);
  return Boolean(
    (root && !isReservedRoute(root[1])) || (legacy && !isReservedRoute(legacy[1])),
  );
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const path = request.nextUrl.pathname;
  const shortlinkRequest = isShortlinkPath(path);
  const contentSecurityPolicy = createContentSecurityPolicy(nonce, shortlinkRequest);
  const requestHeaders = new Headers(request.headers);

  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  if (shortlinkRequest) {
    // Do not set a visitor identifier on the pre-countdown notice page.
    // The consent endpoint issues it only after an explicit accepted choice.
    response.headers.set("Referrer-Policy", "same-origin");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|favicon.svg|.*\\.(?:png|jpg|jpeg|gif|webp|avif|ico|woff2)$).*)",
  ],
};
