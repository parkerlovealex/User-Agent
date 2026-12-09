"use client";

import "./globals.css";
import styles from "./global-error.module.css";
import { inter } from "./fonts";

const FALLBACK_SITE_URL = "https://your-project.vercel.app";

function getErrorPageUrl(path: string): string {
  const configuredSiteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || FALLBACK_SITE_URL;

  try {
    return new URL(path, configuredSiteUrl).toString();
  } catch {
    return new URL(path, FALLBACK_SITE_URL).toString();
  }
}

type GlobalErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function GlobalError({ reset }: GlobalErrorProps) {
  const homeUrl = getErrorPageUrl("/");
  const privacyUrl = getErrorPageUrl("/privacy");

  return (
    <html lang="en" className={inter.variable}>
      <body>
        <div className="site-shell">
          <a className="skip-link" href="#global-error-content">
            Skip to content
          </a>
          <header className={styles.header}>
            <div className={styles["header-inner"]}>
              <a className={styles.brand} href={homeUrl} aria-label="User-Agent home">
                <svg
                  className={styles["brand-mark"]}
                  viewBox="0 0 40 40"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M20 7V33M7 20H33"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="2.4"
                  />
                  <g fill="currentColor">
                    <circle cx="20" cy="20" r="4.5" />
                    <circle cx="20" cy="7" r="2.5" />
                    <circle cx="33" cy="20" r="2.5" />
                    <circle cx="20" cy="33" r="2.5" />
                    <circle cx="7" cy="20" r="2.5" />
                  </g>
                </svg>
                <span>User-Agent</span>
              </a>
              <nav className={styles.navigation} aria-label="Primary navigation">
                <a href={homeUrl}>Checker</a>
                <a href={privacyUrl}>Privacy</a>
              </nav>
            </div>
          </header>
          <main className="site-main" id="global-error-content" tabIndex={-1}>
            <section
              className={styles.page}
              role="alert"
              aria-labelledby="global-error-title"
            >
              <h1 className={styles.heading} id="global-error-title">
                Something went wrong
              </h1>
              <p className={styles.description}>
                The page could not be displayed. Please try again.
              </p>
              <button className={styles["retry-button"]} type="button" onClick={reset}>
                Try again
              </button>
            </section>
          </main>
          <footer className={styles.footer}>
            <a href={privacyUrl}>Privacy Policy and Terms</a>
          </footer>
        </div>
      </body>
    </html>
  );
}
