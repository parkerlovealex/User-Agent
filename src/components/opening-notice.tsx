"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { readObservations } from "@/lib/browser-observations";
import type { Observations } from "@/lib/collection-validation";
import { noticeCountdownMs } from "@/lib/collection-flow";
import {
  createOpeningClock,
  openingPlatform,
  openingTarget,
} from "@/lib/opening-navigation";
import { AbuseReportForm } from "@/components/abuse-report-form";

export function OpeningNotice({
  opening,
  androidIntentHref,
  universalLinkHref,
  browserHref,
  nativeHref,
  nativePlatform,
  appName,
  contentType,
  slug,
  qrOrigin = false,
}: {
  opening?: string;
  androidIntentHref: string;
  universalLinkHref: string;
  browserHref: string;
  nativeHref?: string;
  nativePlatform?: "android" | "ios" | null;
  appName?: string | null;
  contentType?: string | null;
  slug: string | null;
  qrOrigin?: boolean;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [status, setStatus] = useState("Opening automatically in 3 seconds.");
  const clock = useRef(createOpeningClock(noticeCountdownMs));
  const choiceSent = useRef(false);
  const cancelled = useRef(false);

  const stopCountdown = useCallback(() => {
    clock.current.stop();
  }, []);

  const sendChoice = useCallback(async () => {
    if (!opening || choiceSent.current || cancelled.current) return;
    choiceSent.current = true;

    // Collection begins only after an explicit visitor choice. The app link
    // remains a direct anchor navigation; browser navigation may wait for this
    // best-effort collection sequence because it does not need app user activation.
    try {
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
      if (!grant || cancelled.current) return;
      const local: Observations | null = await readObservations().catch(() => null);
      if (!local || cancelled.current) return;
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

  const appTarget = useCallback(
    (automatic: boolean) =>
      openingTarget(
        {
          browserHref,
          androidIntentHref,
          universalLinkHref,
          nativeHref,
          nativePlatform,
        },
        openingPlatform(
          navigator.userAgent,
          navigator.platform,
          navigator.maxTouchPoints,
        ),
        automatic,
      ),
    [browserHref, androidIntentHref, universalLinkHref, nativeHref, nativePlatform],
  );

  function chooseApp(event: MouseEvent<HTMLAnchorElement>) {
    if (cancelled.current) {
      event.preventDefault();
      return;
    }
    stopCountdown();
    setStatus("Opening destination. If it does not open, use a button below.");
    event.currentTarget.href = appTarget(false);
    void sendChoice();
  }

  function chooseBrowser(event: MouseEvent<HTMLAnchorElement>) {
    if (cancelled.current) {
      event.preventDefault();
      return;
    }
    stopCountdown();
    setStatus("Opening destination. If it does not open, use a button below.");
    if (!opening) return;
    event.preventDefault();
    const collectionAttempt = sendChoice();
    const navigationDeadline = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1800);
    });
    void Promise.race([collectionAttempt, navigationDeadline]).finally(() => {
      if (!cancelled.current) window.location.href = browserHref;
    });
  }

  function cancel() {
    // Cancel is intentionally unrecorded: it stops the countdown and leaves.
    cancelled.current = true;
    stopCountdown();
  }

  useEffect(() => {
    const resetClock = () => clock.current.resetClock(performance.now());
    resetClock();
    const leave = () => {
      cancelled.current = true;
      stopCountdown();
    };
    document.addEventListener("visibilitychange", resetClock);
    window.addEventListener("pagehide", leave);
    const timer = window.setInterval(() => {
      const tick = clock.current.tick(performance.now(), document.hidden);
      if (tick.stopped && !tick.complete) {
        window.clearInterval(timer);
        return;
      }
      if (document.hidden) return;
      setElapsed(tick.elapsed);
      const remaining = Math.max(
        0,
        Math.ceil((noticeCountdownMs - tick.elapsed) / 1000),
      );
      if (tick.complete) {
        // Navigation only. Never call sendChoice, readObservations or consent APIs here.
        stopCountdown();
        window.clearInterval(timer);
        setStatus("Opening destination. If it does not open, use a button below.");
        try {
          window.location.assign(appTarget(true));
        } catch {
          // Browser/OS may deny external-protocol navigation without a gesture.
          // The direct app and HTTPS fallback buttons remain available.
        }
      } else {
        setStatus(
          `Opening automatically in ${remaining} ${remaining === 1 ? "second" : "seconds"}.`,
        );
      }
    }, 100);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", resetClock);
      window.removeEventListener("pagehide", leave);
    };
  }, [appTarget, stopCountdown]);

  const progress = Math.min(100, (elapsed / noticeCountdownMs) * 100);
  const recommended = progress >= 100;
  return (
    <div className={`opening-flow${recommended ? " opening-flow-ready" : ""}`}>
      <p className="opening-countdown" role="status" aria-live="polite">
        {status}
      </p>
      <progress max={100} value={progress} aria-label="Automatic opening progress" />
      <div className="opening-choice-list" aria-label="Choose how to open this link">
        <a
          className={`button opening-app-choice${recommended ? " recommended" : ""}`}
          href={nativeHref && !nativePlatform ? nativeHref : universalLinkHref}
          onClick={chooseApp}
        >
          Open in app
        </a>
        <a
          className="button secondary opening-browser-choice"
          href={browserHref}
          onClick={chooseBrowser}
        >
          Open in browser
        </a>
        <Link
          className="button secondary opening-cancel"
          href="/"
          prefetch={false}
          onClick={cancel}
        >
          Cancel
        </Link>
      </div>
      {appName ? (
        <p className="small muted">
          Detected: {appName}
          {contentType ? ` · ${contentType}` : ""}. Your device may open the app if it
          supports the selected link. If the browser blocks automatic app opening, use
          the app or browser button. Some in-app browsers may keep the link in this
          view. If that happens, use the host app&apos;s menu to open it in your
          browser.
        </p>
      ) : (
        <p className="small muted">
          No app was identified. The app option uses the same safe HTTPS link; otherwise
          choose Open in browser. Some in-app browsers may keep the link in this view;
          use the host app&apos;s menu to open it in your browser if needed.
        </p>
      )}
      <noscript>
        <div className="opening-noscript-actions">
          <p>
            JavaScript is disabled. You can still open the safe HTTPS destination or
            cancel.
          </p>
          <a className="button" href={browserHref}>
            Open in browser
          </a>
          <Link className="button secondary" href="/" prefetch={false}>
            Cancel
          </Link>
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
