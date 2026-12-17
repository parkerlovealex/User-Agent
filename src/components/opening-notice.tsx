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
import Link from "next/link";

export function OpeningNotice({
  opening,
  continuation,
  directTarget,
  appName,
  slug,
  qrOrigin = false,
}: {
  opening?: string;
  continuation?: string;
  directTarget?: string;
  appName?: string | null;
  slug: string | null;
  qrOrigin?: boolean;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(
    appName ? `Opening ${appName} in 3 seconds` : "Opening in 3 seconds",
  );
  const elapsedRef = useRef(0);
  const stopped = useRef(false);
  const observations = useRef<Promise<Observations | null> | null>(null);

  const continueAfterNotice = useCallback(async () => {
    if (stopped.current) return;
    stopped.current = true;
    setBusy(true);

    // When collection is disabled, the same three-second notice still applies,
    // but no browser observations or collection requests are made.
    if (directTarget) {
      setStatus(appName ? `Opening ${appName}` : "Opening your destination");
      window.location.replace(directTarget);
      return;
    }

    if (!opening || !continuation) {
      setStatus("Opening your destination");
      window.location.replace("/");
      return;
    }

    setStatus(appName ? `Preparing to open ${appName}` : "Opening your link");
    const serverOnlyContinuation = `${continuation}&noscript=1${qrOrigin ? "&qr=1" : ""}`;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), submissionWaitMs);
    try {
      // Device observations are not read until the full notice has elapsed.
      observations.current = readObservations().catch(() => null);
      const local = await waitForLocalCollection(observations.current);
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
      observations.current = null;
    }
  }, [appName, continuation, directTarget, opening, qrOrigin]);

  useEffect(() => {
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
      setStatus(
        appName
          ? `Opening ${appName} in ${remaining} ${remaining === 1 ? "second" : "seconds"}`
          : `Opening in ${remaining} ${remaining === 1 ? "second" : "seconds"}`,
      );
      if (elapsedRef.current >= noticeCountdownMs) {
        window.clearInterval(timer);
        void continueAfterNotice();
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [appName, continueAfterNotice]);

  function cancel() {
    if (stopped.current) return;
    stopped.current = true;
    observations.current = null;
    setBusy(true);
    setStatus("Cancelled");
    // The Link performs the local navigation. Stopping synchronously here
    // prevents the countdown from starting consent or collection during it.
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
        aria-label={appName ? `Time before ${appName} opens` : "Time before the link opens"}
      />
      <Link
        href="/"
        className="button secondary opening-cancel"
        aria-disabled={busy}
        onClick={(event) => {
          if (stopped.current) {
            event.preventDefault();
            return;
          }
          cancel();
        }}
      >
        Cancel / Go back
      </Link>
      {slug && (
        <details className="opening-report">
          <summary>Report this link</summary>
          <AbuseReportForm slug={slug} />
        </details>
      )}
    </div>
  );
}
