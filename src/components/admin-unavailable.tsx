import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import styles from "./admin.module.css";

type AdminUnavailableProps = { retryHref?: "/admin" | "/admin/records" };

export function AdminUnavailable({ retryHref = "/admin" }: AdminUnavailableProps) {
  return (
    <section className={styles["service-notice"]} role="status">
      <AlertTriangle size={24} aria-hidden="true" />
      <h1 className={styles["admin-title"]}>Admin data is unavailable</h1>
      <p>
        The visitor database could not be reached. Confirm the Neon connection, apply
        the database migrations and retry this page.
      </p>
      <Link
        className={`${styles["admin-button"]} ${styles["secondary-button"]}`}
        href={retryHref}
      >
        Retry
      </Link>
    </section>
  );
}
