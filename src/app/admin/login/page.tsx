import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin-login-form";
import styles from "@/components/admin-login.module.css";
import { getAdminSession } from "@/lib/admin-auth";
import { Brand } from "@/components/brand";
export const metadata = { title: "Admin sign in" };
export default async function Login() {
  if (await getAdminSession()) redirect("/admin");
  return (
    <main className="public-page" id="main">
      <section className={styles["login-page"]}>
        <Brand />
        <div className={styles["login-heading"]}>
          <h1 className={styles["login-title"]}>Admin sign in</h1>
          <p className={styles["login-description"]}>
            Access your Smartlinks and device records.
          </p>
        </div>
        <div className={styles["login-card"]}>
          <AdminLoginForm />
        </div>
      </section>
    </main>
  );
}
