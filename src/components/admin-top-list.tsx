import type { AdminTopRow } from "@/lib/admin-data";
import styles from "./admin.module.css";

type AdminTopListProps = {
  title: string;
  rows: AdminTopRow[];
  emptyText: string;
};

export function AdminTopList({ title, rows, emptyText }: AdminTopListProps) {
  return (
    <section className={styles.panel} aria-label={title}>
      <h2 className={styles["panel-title"]}>{title}</h2>
      {rows.length ? (
        <ol className={styles["top-list"]}>
          {rows.map((row) => (
            <li className={styles["top-row"]} key={row.label}>
              <span className={styles["top-label"]}>{row.label}</span>
              <strong className={styles["top-count"]}>
                {row.count.toLocaleString("en-US")}
              </strong>
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles["admin-description"]}>{emptyText}</p>
      )}
    </section>
  );
}
