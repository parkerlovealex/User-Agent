import type { ReactNode } from "react";
import Link from "next/link";
import { LayoutDashboard, ListFilter } from "lucide-react";
import { AdminLogout } from "./admin-logout";
import styles from "./admin.module.css";

type AdminShellProps = {
  children: ReactNode;
  active: "overview" | "records";
};

export function AdminShell({ children, active }: AdminShellProps) {
  return (
    <section className={styles["admin-root"]}>
      <div className={styles["admin-container"]}>
        <div className={styles["admin-heading"]}>
          <div>
            <p className={styles["admin-description"]}>Owner administration</p>
          </div>
          <AdminLogout />
        </div>
        <nav className={styles["admin-navigation"]} aria-label="Admin navigation">
          <Link
            className={styles["admin-link"]}
            href="/admin"
            aria-current={active === "overview" ? "page" : undefined}
          >
            <LayoutDashboard size={20} aria-hidden="true" />
            Overview
          </Link>
          <Link
            className={styles["admin-link"]}
            href="/admin/records"
            aria-current={active === "records" ? "page" : undefined}
          >
            <ListFilter size={20} aria-hidden="true" />
            Visitor records
          </Link>
        </nav>
        {children}
      </div>
    </section>
  );
}
