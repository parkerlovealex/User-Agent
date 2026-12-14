"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { readObservations } from "@/lib/browser-observations";
import { destinationUrl } from "@/lib/validation";
const subscribe = () => () => {};

export function ConsentChoice({
  opening,
  fallback,
}: {
  opening: string;
  fallback: string;
}) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [busy, setBusy] = useState(false);
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => {
    function restore(e: PageTransitionEvent) {
      if (e.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pageshow", restore);
      inFlight.current?.abort();
    };
  }, []);
  async function choose(decision: "accept" | "decline") {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    const leave = (target: string) => {
      if (!controller.signal.aborted) {
        controller.abort();
        window.location.replace(target);
      }
    };
    const timeout = setTimeout(() => leave(fallback), 4500);
    let target = fallback;
    try {
      const consent = await fetch("/api/consent", {
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opening, decision }),
      });
      if (!consent.ok) return;
      if (decision === "decline") {
        target = destinationUrl((await consent.json()).redirect) ?? fallback;
        return;
      }
      const { grant } = await consent.json();
      if (typeof grant !== "string" || controller.signal.aborted) return;
      const data = await readObservations();
      if (controller.signal.aborted) return;
      const collected = await fetch("/api/collect", {
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", "X-Smartlink-Consent": grant },
        body: JSON.stringify(data),
      });
      if (collected.ok)
        target = destinationUrl((await collected.json()).redirect) ?? fallback;
    } catch {
      /* The configured fallback is available even during a network failure. */
    } finally {
      clearTimeout(timeout);
      leave(target);
    }
  }
  return (
    <div className="choice">
      <noscript>
        Sharing requires JavaScript. You can still continue without sharing.
      </noscript>
      {hydrated && (
        <button
          type="button"
          className="button"
          onClick={() => choose("accept")}
          disabled={busy}
        >
          {busy ? "Continuing…" : "Accept and continue"}
        </button>
      )}
      <form
        method="post"
        action="/api/consent"
        onSubmit={(event) => {
          event.preventDefault();
          void choose("decline");
        }}
      >
        <input type="hidden" name="opening" value={opening} />
        <input type="hidden" name="decision" value="decline" />
        <button className="button secondary" type="submit" disabled={busy}>
          Continue without sharing
        </button>
      </form>
    </div>
  );
}
