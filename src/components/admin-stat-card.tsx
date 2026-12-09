import styles from "./admin.module.css";

type AdminStatCardProps = {
  label: string;
  value: number;
  note: string;
};

export function AdminStatCard({ label, value, note }: AdminStatCardProps) {
  return (
    <article className={styles["stat-card"]}>
      <span className={styles["stat-label"]}>{label}</span>
      <strong className={styles["stat-value"]}>{value.toLocaleString("en-US")}</strong>
      <span className={styles["stat-note"]}>{note}</span>
    </article>
  );
}
