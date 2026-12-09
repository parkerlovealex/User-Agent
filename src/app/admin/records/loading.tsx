import styles from "@/components/admin.module.css";

export default function AdminRecordsLoading() {
  return (
    <section
      className={styles["admin-root"]}
      aria-busy="true"
      aria-label="Loading visitor records"
    >
      <div className={styles["admin-container"]}>
        <div className={styles["skeleton-block"]} />
        <div className={styles["skeleton-block"]} />
        <div className={styles["records-list"]}>
          {Array.from({ length: 5 }, (_, index) => (
            <div className={styles["skeleton-block"]} key={index} />
          ))}
        </div>
      </div>
    </section>
  );
}
