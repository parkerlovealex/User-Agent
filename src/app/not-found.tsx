import Link from "next/link";
import styles from "./not-found.module.css";

export default function NotFound() {
  return (
    <section className={styles.page} aria-labelledby="not-found-title">
      <p className={styles.status}>404</p>
      <h1 className={styles.heading} id="not-found-title">
        Page not found
      </h1>
      <p className={styles.description}>
        The page you requested does not exist or may have been moved.
      </p>
      <Link className={styles["home-link"]} href="/">
        Return to User-Agent
      </Link>
    </section>
  );
}
