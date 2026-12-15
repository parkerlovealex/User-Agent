import { getClientIp } from "@/lib/request-security";

export const dynamic = "force-dynamic";

// Project-controlled diagnostic echo for the NEXORA service-worker routing
// test (/nexora-sw-test). Returns only the server-observed egress IP from
// the trusted Vercel header, the caller-supplied request id and a
// timestamp. Nothing is stored or logged by this handler.
export function GET(request: Request) {
  const rawId = new URL(request.url).searchParams.get("id") ?? "";
  const id = /^[A-Za-z0-9_-]{1,64}$/.test(rawId) ? rawId : null;
  return Response.json(
    { ip: getClientIp(request.headers), id, ts: new Date().toISOString() },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}
