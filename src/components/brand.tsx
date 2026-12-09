import Link from "next/link";
import styles from "./site-shell.module.css";

export function Brand() {
  return (
    <Link className={styles.brand} href="/" aria-label="User-Agent home">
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
      <span className={styles["brand-text"]}>User-Agent</span>
    </Link>
  );
}
