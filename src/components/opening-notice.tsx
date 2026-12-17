"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { readObservations } from "@/lib/browser-observations";
import type { Observations } from "@/lib/collection-validation";
import { noticeCountdownMs } from "@/lib/collection-flow";
import { AbuseReportForm } from "@/components/abuse-report-form";

export function OpeningNotice({
  opening,
  androidIntentHref,
  universalLinkHref,
  browserHref,
  appName,
  contentType,
  slug,
  qrOrigin = false,
}: {
  opening?: string;
  androidIntentHref: string;
  universalLinkHref: string;
  browserHref: string;
  appName?: string | null;
  contentType?: string | null;
  slug: string | null;
  qrOrigin?: boolean;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [status, setStatus] = useState("Choose where to open this link. The recommendation will highlight in 3 seconds.");
  const elapsedRef = useRef(0);
  const stopped = useRef(false);
  const choiceSent = useRef(false);

  const stopCountdown = useCallback(() => {
    stopped.current = true;
  }, []);

  const sendChoice = useCallback(async () => {
    if (!opening || choiceSent.current) return;
    choiceSent.current = true;

    // Collection begins only after an explicit visitor choice. The app link
    // remains a direct anchor navigation; browser navigation may wait for this
    // best-effort collection sequence because it does not need app user activation.
    try {
      const observations: Promise<Observations | null> = readObservations().catch(() => null);
      const consentResponse = await fetch("/api/consent", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opening, decision: "accept" }),
      });
      if (!consentResponse.ok) return;
      const result = (await consentResponse.json()) as { grant?: unknown };
      const grant = typeof result.grant === "string" ? result.grant : null;
      const local = await observations;
      if (!grant || !local) return;
      await fetch("/api/collect", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
          "X-Smartlink-Consent": grant,
          ...(qrOrigin ? { "X-Smartlink-QR": "1" } : {}),
        },
        body: JSON.stringify(local),
      });
    } catch {
      // A visitor's explicit open choice must work even if collection is unavailable.
    }
  }, [opening, qrOrigin]);

  function chooseApp(event: MouseEvent<HTMLAnchorElement>) {
    stopCountdown();
    const agent = navigator.userAgent;
    const isAndroid = /Android/i.test(agent);
    const isAppleMobile = /iPhone|iPad|iPod/i.test(agent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    event.currentTarget.href = isAndroid
      ? androidIntentHref
      : isAppleMobile
        ? universalLinkHref
        : browserHref;
    sendChoice();
  }

  function chooseBrowser(event: MouseEvent<HTMLAnchorElement>) {
    stopCountdown();
    if (!opening) return;
    event.preventDefault();
    const collectionAttempt = sendChoice();
    const navigationDeadline = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1800);
    });
    void Promise.race([collectionAttempt, navigationDeadline]).finally(() => {
      window.location.href = browserHref;
    });
  }

  function cancel() {
    // Cancel is intentionally unrecorded: it stops the countdown and leaves.
    stopCountdown();
  }

  useEffect(() => {
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (stopped.current) {
        window.clearInterval(timer);
        return;
      }
      if (document.hidden) {
        last = now;
        return;
      }
      elapsedRef.current = Math.min(noticeCountdownMs, elapsedRef.current + now - last);
      last = now;
      setElapsed(elapsedRef.current);
      const remaining = Math.max(0, Math.ceil((noticeCountdownMs - elapsedRef.current) / 1000));
      if (elapsedRef.current >= noticeCountdownMs) {
        setStatus("Ready — choose Open in app or Open in browser.");
        window.clearInterval(timer);
      } else {
        setStatus(`Choose where to open this link. Recommendation highlight in ${remaining} ${remaining === 1 ? "second" : "seconds"}.`);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  const progress = Math.min(100, (elapsed / noticeCountdownMs) * 100);
  const recommended = progress >= 100;
  return (
    <div className={`opening-flow${recommended ? " opening-flow-ready" : ""}`}>
      <p className="opening-countdown" role="status" aria-live="polite">{status}</p>
      <progress
        max={100}
        value={progress}
        aria-label="Recommendation highlight progress"
      />
      <div className="opening-choice-list" aria-label="Choose how to open this link">
        <a
          className={`button opening-app-choice${recommended ? " recommended" : ""}`}
          href={universalLinkHref}
          aria-label={appName ? `Open in ${appName}` : "Open in app if supported"}
          onClick={chooseApp}
        >
          Open in app
        </a>
        <a className="button secondary opening-browser-choice" href={browserHref} onClick={chooseBrowser}>
          Open in browser
        </a>
        <Link className="button secondary opening-cancel" href="/" prefetch={false} onClick={cancel}>
          Cancel
        </Link>
      </div>
      {appName ? <p className="small muted">Detected: {appName}{contentType ? ` · ${contentType}` : ""}. Your device may open the app if it supports this HTTPS link. Some in-app browsers may keep the link in this view. If that happens, use the host app&apos;s menu to open it in your browser.</p> : <p className="small muted">No app was identified. The app option uses the same safe HTTPS link; otherwise choose Open in browser. Some in-app browsers may keep the link in this view; use the host app&apos;s menu to open it in your browser if needed.</p>}
      <noscript>
        <div className="opening-noscript-actions">
          <p>JavaScript is disabled. You can still open the safe HTTPS destination or cancel.</p>
          <a className="button" href={browserHref}>Open in browser</a>
          <Link className="button secondary" href="/" prefetch={false}>Cancel</Link>
        </div>
      </noscript>
      {slug && (
        <details className="opening-report">
          <summary>Report this link</summary>
          <AbuseReportForm slug={slug} />
        </details>
      )}
    </div>
  );
}
