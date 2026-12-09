"use client";

import Link from "next/link";
import { Info } from "lucide-react";
import styles from "./consent-gate.module.css";

type ConsentGateProps = {
  onAgree: () => void;
  onDisagree: () => void;
  isSubmitting: boolean;
  error: string | null;
};

export function ConsentGate({
  onAgree,
  onDisagree,
  isSubmitting,
  error,
}: ConsentGateProps) {
  return (
    <section
      className={styles.page}
      aria-labelledby="consent-title"
      aria-describedby="consent-description"
      aria-busy={isSubmitting}
    >
      <div className={styles.panel}>
        <h1 className={styles.heading} id="consent-title">
          Before you use the checker
        </h1>
        <p className={styles.introduction} id="consent-description">
          Please review how User-Agent processes visitor information before continuing.
        </p>
        <div className={styles.information}>
          <h2 className={styles.subheading}>Information collected after agreement</h2>
          <p>
            After you agree, the checker records your public IP address, full
            User-Agent, parsed browser, operating system and device, available Client
            Hints, language, timezone, screen dimensions, approved page path, reduced
            referrer and visit timestamps. The site operator can review these records.
          </p>
          <p>
            Available IP location and network information may be enriched through
            ipwho.is over HTTPS when enabled. Approximate coordinates may be included.
            Reverse DNS may query the server&apos;s DNS resolver. Bot and link-preview
            classification is applied only to post-consent collection requests. Optional
            IP and DNS tools send only submitted lookup targets to the respective
            external services. Subnet calculations run in your browser. Optional privacy
            and WebRTC diagnostics run only when you start them; their results stay in
            the page.
          </p>
          <p>
            A first-party HttpOnly session cookie groups your visits. Application
            session, page-view, IP/network and consent records are scheduled for
            deletion after 90 days.
          </p>
        </div>
        <div className={styles.notice}>
          <Info
            className={styles["notice-icon"]}
            size={20}
            strokeWidth={2}
            aria-hidden="true"
          />
          <p>
            Nothing is stored in the application database and no IP enrichment request
            is made before you choose Agree &amp; Continue. Vercel may independently
            process infrastructure request logs as described in the Privacy Policy.
          </p>
        </div>
        <p className={styles["policy-text"]}>
          Read the <Link href="/privacy">Privacy Policy and Terms of Use</Link> before
          making your choice.
        </p>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.actions}>
          <button
            className={`${styles.button} ${styles["primary-button"]}`}
            type="button"
            onClick={onAgree}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Saving choice…" : "Agree & Continue"}
          </button>
          <button
            className={`${styles.button} ${styles["secondary-button"]}`}
            type="button"
            onClick={onDisagree}
            disabled={isSubmitting}
          >
            Disagree
          </button>
        </div>
      </div>
    </section>
  );
}
