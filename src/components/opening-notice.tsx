"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { readObservations } from "@/lib/browser-observations";
import type { Observations } from "@/lib/collection-validation";
import {
  noticeCountdownMs,
  submissionWaitMs,
  waitForLocalCollection,
} from "@/lib/collection-flow";
import { destinationUrl } from "@/lib/validation";
import { AbuseReportForm } from "@/components/abuse-report-form";

export function OpeningNotice({
  opening,
  continuation,
  slug,
  qrOrigin = false,
}: {
  opening: string;
  continuation: string;
  slug: string | null;
  qrOrigin?: boolean;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Opening in 3 seconds");
  const elapsedRef = useRef(0);
  const stopped = useRef(false);
  const observations = useRef<Promise<Observations | null> | null>(null);

  const continueAfterNotice = useCallback(async () => {
    if (stopped.current) return;
    stopped.current = true;
    setBusy(true);
    setStatus("Opening your link");
    const serverOnlyContinuation = `${continuation}&noscript=1${qrOrigin ? "&qr=1" : ""}`;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), submissionWaitMs);
    try {
      const local = await waitForLocalCollection(
        observations.current ?? Promise.resolve(null),
      );
      if (!local) {
        window.location.replace(serverOnlyContinuation);
        return;
      }
      const choice = await fetch("/api/consent", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opening, decision: "accept" }),
      });
      if (!choice.ok) {
        window.location.replace(serverOnlyContinuation);
        return;
      }
      const { grant } = await choice.json();
      if (typeof grant !== "string" || controller.signal.aborted) {
        window.location.replace(serverOnlyContinuation);
        return;
      }
      const collected = await fetch("/api/collect", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        keepalive: true,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "X-Smartlink-Consent": grant,
          ...(qrOrigin ? { "X-Smartlink-QR": "1" } : {}),
        },
        body: JSON.stringify(local),
      });
      if (!collected.ok) {
        window.location.replace(serverOnlyContinuation);
        return;
      }
      const result = await collected.json();
      const target = destinationUrl(result.redirect);
      window.location.replace(target ?? serverOnlyContinuation);
    } catch {
      window.location.replace(serverOnlyContinuation);
    } finally {
      window.clearTimeout(timeout);
      // Clear the local reference so no payload remains retained after navigation starts.
      observations.current = null;
    }
  }, [continuation, opening, qrOrigin]);

  useEffect(() => {
    // All observations stay in this tab's memory. No request is made during the notice.
    observations.current ??= readObservations().catch(() => null);
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (document.hidden || stopped.current) {
        last = now;
        return;
      }
      elapsedRef.current = Math.min(
        noticeCountdownMs,
        elapsedRef.current + now - last,
      );
      last = now;
      setElapsed(elapsedRef.current);
      const remaining = Math.max(
        0,
        Math.ceil((noticeCountdownMs - elapsedRef.current) / 1000),
      );
      setStatus(`Opening in ${remaining} ${remaining === 1 ? "second" : "seconds"}`);
      if (elapsedRef.current >= noticeCountdownMs) {
        window.clearInterval(timer);
        void continueAfterNotice();
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [continueAfterNotice]);

  async function cancel() {
    if (stopped.current) return;
    stopped.current = true;
    observations.current = null;
    setBusy(true);
    setStatus("Cancelling");
    const cancelFallback = `${continuation}&cancel=1`;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), submissionWaitMs);
    try {
      const response = await fetch("/api/consent", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        keepalive: true,
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opening, decision: "decline" }),
      });
      const result = response.ok ? await response.json() : null;
      const target = destinationUrl(result?.redirect);
      window.location.replace(target ?? cancelFallback);
    } catch {
      window.location.replace(cancelFallback);
    } finally {
      window.clearTimeout(timeout);
    }
  }

  const progress = Math.min(100, (elapsed / noticeCountdownMs) * 100);
  return (
    <div className="opening-flow">
      <p className="opening-countdown" role="status" aria-live="polite">
        {status}
      </p>
      <progress
        max={100}
        value={progress}
        aria-label="Time before the link opens"
      />
      <form
        action="/api/consent"
        method="post"
        className="opening-cancel-form"
        onSubmit={(event) => {
          event.preventDefault();
          void cancel();
        }}
      >
        <input type="hidden" name="opening" value={opening} />
        <input type="hidden" name="decision" value="cancel" />
        <button
          type="submit"
          className="button secondary opening-cancel"
          disabled={busy}
        >
          Cancel / Go back
        </button>
      </form>
      {slug && (
        <details className="opening-report">
          <summary>Report this link</summary>
          <AbuseReportForm slug={slug} />
        </details>
      )}
    </div>
  );
}
