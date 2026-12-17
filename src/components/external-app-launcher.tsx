"use client";

import { useCallback, useEffect, useState } from "react";

export function ExternalAppLauncher({
  appName,
  destination,
  fallbackUrl,
}: {
  appName: string;
  destination: string;
  fallbackUrl: string;
}) {
  const [launchAttempted, setLaunchAttempted] = useState(false);
  const [status, setStatus] = useState(`Preparing to open ${appName}…`);

  const launch = useCallback(() => {
    setLaunchAttempted(true);
    setStatus(`Attempting to open ${appName}…`);
    try {
      window.location.assign(destination);
    } catch {
      setStatus(`Could not open ${appName}. Use the website fallback below.`);
    }
  }, [appName, destination]);

  useEffect(() => {
    let fallbackTimer: number | undefined;
    const launchTimer = window.setTimeout(() => {
      // The countdown already completed on the previous page. Attempt the
      // allowlisted destination automatically; the HTTPS fallback stays visible.
      launch();
      fallbackTimer = window.setTimeout(() => {
        if (document.visibilityState === "visible") {
          setStatus(`If ${appName} did not open, try again or use the website fallback.`);
        }
      }, 1800);
    }, 150);

    return () => {
      window.clearTimeout(launchTimer);
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
    };
  }, [appName, launch]);

  return (
    <div
      className="external-open-actions"
      data-auto-launch-attempted={launchAttempted ? "true" : "false"}
    >
      <p className="small muted" role="status" aria-live="polite">
        {status}
      </p>
      <div className="actions wrap">
        <button className="button secondary" type="button" onClick={launch}>
          Try opening {appName} again
        </button>
        <a
          className="button"
          href={fallbackUrl}
          rel="noopener noreferrer"
        >
          Open website fallback
        </a>
      </div>
    </div>
  );
}
