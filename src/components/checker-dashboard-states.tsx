import styles from "./checker-dashboard.module.css";

export function LoadingState() {
  return (
    <div
      className={styles.loading}
      aria-busy="true"
      aria-label="Loading connection data"
    >
      <div className={styles["skeleton-section"]} />
      <div className={styles["skeleton-section"]} />
      <div className={styles["loading-grid"]}>
        <div className={styles.skeleton} />
        <div className={styles.skeleton} />
        <div className={styles.skeleton} />
      </div>
      <div className={styles["skeleton-agent"]} />
      <div className={styles["skeleton-section"]} />
      <div className={styles["skeleton-section"]} />
      <div className={styles["skeleton-section"]} />
      <div className={styles["skeleton-section"]} />
    </div>
  );
}

export function ErrorState() {
  return (
    <div className={styles.error} role="alert">
      <p>Connection details could not be loaded. Use Refresh results to try again.</p>
    </div>
  );
}
