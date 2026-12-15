"use client";

import { useEffect, useState } from "react";

type Echo = { ip: string | null; id: string | null; ts: string };
type Result =
  | { state: "running" }
  | { state: "done"; page: Echo; worker: Echo }
  | { state: "error"; message: string };

function requestId(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
  return `${prefix}-${random}`.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
}

async function pageEcho(id: string): Promise<Echo> {
  const response = await fetch(`/api/nexora-echo?id=${id}`, {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error(`Page fetch failed: ${response.status}`);
  return (await response.json()) as Echo;
}

function workerEcho(worker: ServiceWorker, id: string): Promise<Echo> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(
      () => reject(new Error("Service worker reply timed out.")),
      15000,
    );
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      const data = event.data as
        { ok: true; body: Echo } | { ok: false; error: string };
      if (data.ok) resolve(data.body);
      else reject(new Error(`Service worker fetch failed: ${data.error}`));
    };
    worker.postMessage({ type: "nexora-echo", id }, [channel.port2]);
  });
}

async function waitForActive(
  registration: ServiceWorkerRegistration,
): Promise<ServiceWorker> {
  if (registration.active) return registration.active;
  const candidate = registration.installing ?? registration.waiting;
  if (!candidate) throw new Error("Service worker did not install.");
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Service worker activation timed out.")),
      15000,
    );
    candidate.addEventListener("statechange", () => {
      if (candidate.state === "activated") {
        clearTimeout(timer);
        resolve();
      } else if (candidate.state === "redundant") {
        clearTimeout(timer);
        reject(new Error("Service worker became redundant."));
      }
    });
  });
  if (!registration.active) throw new Error("Service worker is not active.");
  return registration.active;
}

export function SwTestClient() {
  const [result, setResult] = useState<Result>({ state: "running" });

  useEffect(() => {
    let cancelled = false;
    let registration: ServiceWorkerRegistration | null = null;
    (async () => {
      try {
        if (!("serviceWorker" in navigator))
          throw new Error("Service workers are not supported in this browser.");
        const page = await pageEcho(requestId("page"));
        registration = await navigator.serviceWorker.register("/nexora-sw.js", {
          scope: "/nexora-sw-test/",
          updateViaCache: "none",
        });
        const active = await waitForActive(registration);
        const worker = await workerEcho(active, requestId("sw"));
        if (!cancelled) setResult({ state: "done", page, worker });
      } catch (error) {
        if (!cancelled)
          setResult({
            state: "error",
            message: error instanceof Error ? error.message : String(error),
          });
      } finally {
        if (registration) await registration.unregister().catch(() => {});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (result.state === "running")
    return <p className="muted">Running page and service-worker fetches…</p>;
  if (result.state === "error")
    return (
      <p>
        <strong>ERROR</strong> — {result.message}
      </p>
    );

  const { page, worker } = result;
  const sameRoute = page.ip !== null && page.ip === worker.ip;
  return (
    <div>
      <p>
        Page fetch egress IP:{" "}
        <code className="request-value">{page.ip ?? "unknown"}</code>
      </p>
      <p>
        Service-worker fetch egress IP:{" "}
        <code className="request-value">{worker.ip ?? "unknown"}</code>
      </p>
      <p>
        {page.ip === null || worker.ip === null ? (
          <>
            <strong>NOT TESTED</strong> — the server could not observe an egress IP for
            one of the requests.
          </>
        ) : sameRoute ? (
          <>
            <strong>PASS — same route.</strong> Service-worker traffic exits through the
            same IP as page traffic.
          </>
        ) : (
          <>
            <strong>FAIL — different route.</strong> Service-worker traffic exits
            through a different IP than page traffic.
          </>
        )}
      </p>
      <p className="small muted">
        Request IDs: {page.id ?? "-"} / {worker.id ?? "-"} · {page.ts} / {worker.ts}.
        The temporary service worker has been unregistered.
      </p>
    </div>
  );
}
