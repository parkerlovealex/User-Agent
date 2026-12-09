import Link from "next/link";
import { Brand } from "./brand";
import styles from "./site-shell.module.css";

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <div className={styles["header-inner"]}>
        <Brand />
        <nav className={styles.navigation} aria-label="Primary navigation">
          <Link className={styles["nav-link"]} href="/">
            Checker
          </Link>
          <Link className={styles["nav-link"]} href="/privacy">
            Privacy
          </Link>
        </nav>
      </div>
    </header>
  );
}
