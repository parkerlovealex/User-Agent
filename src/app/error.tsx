"use client";

import styles from "./error.module.css";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ErrorPage({ reset }: ErrorPageProps) {
  return (
    <section className={styles.page} role="alert" aria-labelledby="error-title">
      <h1 className={styles.heading} id="error-title">
        Something went wrong
      </h1>
      <p className={styles.description}>
        We could not load this page. Please try again.
      </p>
      <button className={styles["retry-button"]} type="button" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
