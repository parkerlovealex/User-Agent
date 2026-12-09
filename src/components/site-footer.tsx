import Link from "next/link";
import styles from "./site-shell.module.css";

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles["footer-inner"]}>
        <small className={styles["footer-copyright"]}>
          © {new Date().getFullYear()} User-Agent
        </small>
        <nav className={styles["footer-tools"]} aria-label="Tools navigation">
          <Link className={styles["footer-link"]} href="/tools/ip-lookup">
            IP lookup
          </Link>
          <Link className={styles["footer-link"]} href="/tools/dns-lookup">
            DNS lookup
          </Link>
          <Link className={styles["footer-link"]} href="/tools/subnet-calculator">
            Subnet calculator
          </Link>
          <Link className={styles["footer-link"]} href="/tools/privacy-webrtc">
            Privacy and WebRTC
          </Link>
        </nav>
        <Link className={styles["footer-link"]} href="/privacy">
          Privacy Policy and Terms
        </Link>
      </div>
    </footer>
  );
}
