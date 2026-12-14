import { NextResponse, type NextRequest } from "next/server";

function createContentSecurityPolicy(nonce: string, publicChoice: boolean): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    publicChoice ? "form-action 'self' https: http:" : "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
  ];

  return directives.join("; ");
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const path = request.nextUrl.pathname;
  const publicChoice =
    path.startsWith("/s/") || /^\/[34679CdfHjKmnPrUvWxY]{4,7}$/.test(path);
  const contentSecurityPolicy = createContentSecurityPolicy(nonce, publicChoice);
  const requestHeaders = new Headers(request.headers);

  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  if (publicChoice) response.headers.set("Referrer-Policy", "same-origin");
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|favicon.svg|.*\\.(?:png|jpg|jpeg|gif|webp|avif|ico|woff2)$).*)",
  ],
};
