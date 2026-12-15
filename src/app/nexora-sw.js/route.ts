export const dynamic = "force-dynamic";

// Temporary diagnostic service worker for /nexora-sw-test. It intercepts
// nothing: on a "nexora-echo" message it fetches the echo endpoint from
// the service-worker context and replies with the observed egress IP, so
// the page can compare page-fetch routing with service-worker routing.
// The page unregisters it immediately after the test.
const SERVICE_WORKER = `"use strict";
self.addEventListener("install", () => {
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "nexora-echo" || !event.ports || !event.ports[0]) return;
  const port = event.ports[0];
  const id = typeof data.id === "string" ? data.id : "";
  fetch("/api/nexora-echo?id=" + encodeURIComponent(id), {
    cache: "no-store",
    credentials: "same-origin",
  })
    .then((response) => response.json())
    .then((body) => port.postMessage({ ok: true, body }))
    .catch((error) =>
      port.postMessage({ ok: false, error: String(error) }),
    );
});
`;

export function GET() {
  return new Response(SERVICE_WORKER, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "private, no-store, max-age=0",
      "Service-Worker-Allowed": "/",
    },
  });
}
