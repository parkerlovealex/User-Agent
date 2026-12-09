import styles from "@/components/admin.module.css";

export default function AdminLoading() {
  return (
    <section
      className={styles["admin-root"]}
      aria-busy="true"
      aria-label="Loading admin overview"
    >
      <div className={styles["admin-container"]}>
        <div className={styles["skeleton-grid"]}>
          {Array.from({ length: 4 }, (_, index) => (
            <div className={styles["skeleton-block"]} key={index} />
          ))}
        </div>
        <div className={styles["analytics-grid"]}>
          {Array.from({ length: 4 }, (_, index) => (
            <div className={styles["skeleton-block"]} key={index} />
          ))}
        </div>
      </div>
    </section>
  );
}
