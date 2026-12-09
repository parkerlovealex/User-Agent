"use client";

import { RefreshCw } from "lucide-react";
import { useVisitorTracking } from "./visitor-tracking-provider";
import { ErrorState, LoadingState } from "./checker-dashboard-states";
import { ResultState } from "./checker-dashboard-result";
import styles from "./checker-dashboard.module.css";

export function CheckerDashboard() {
  const { status, result, retry } = useVisitorTracking();
  const loading = status === "idle" || status === "loading";
  const recorded = result?.recordingStatus === "confirmed";

  return (
    <section className={styles.page} aria-labelledby="checker-title">
      <header className={styles.header}>
        <h1 id="checker-title">Your connection</h1>
        <p>
          Inspect the User-Agent, IP address, browser and device signals available for
          this request.
        </p>
        <button
          className={styles.retry}
          type="button"
          onClick={retry}
          disabled={loading}
        >
          <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />
          {loading ? "Checking connection…" : "Refresh results"}
        </button>
        <p role="status" className={styles["recording-status"]}>
          {loading ? "Checking connection and visit recording." : null}
          {status === "error"
            ? "Connection check failed. Recording is not confirmed."
            : null}
          {status === "success" && recorded ? "Visit recorded after consent." : null}
          {status === "success" && !recorded
            ? "Visit recording is not confirmed. Available diagnostic results are shown below."
            : null}
        </p>
      </header>
      {status === "error" ? <ErrorState /> : null}
      {loading ? <LoadingState /> : null}
      {status === "success" && result ? <ResultState data={result} /> : null}
      {status === "success" && recorded ? (
        <p className={styles.retention}>
          Application visitor records are scheduled for deletion after 90 days.
        </p>
      ) : null}
    </section>
  );
}
