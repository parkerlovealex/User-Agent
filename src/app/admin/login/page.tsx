import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin-login-form";
import styles from "@/components/admin-login.module.css";
import { getAdminSession } from "@/lib/admin-auth";

export const metadata: Metadata = {
  alternates: { canonical: "/admin/login" },
  title: "Admin sign in",
  description:
    "Sign in to the User-Agent owner administration area to review consented visitor sessions and checker activity.",
  openGraph: {
    type: "website",
    title: "Admin sign in",
    description:
      "Sign in to the User-Agent owner administration area to review consented visitor sessions and checker activity.",
    url: "/admin/login",
    images: ["/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Admin sign in",
    description:
      "Sign in to the User-Agent owner administration area to review consented visitor sessions and checker activity.",
    images: ["/og-image.png"],
  },
};

export default async function AdminLoginPage() {
  if (await getAdminSession()) redirect("/admin");
  return (
    <section className={styles["login-page"]}>
      <div className={styles["login-heading"]}>
        <h1 className={styles["login-title"]}>Admin sign in</h1>
        <p className={styles["login-description"]}>
          Sign in to review consented visitor sessions and checker activity.
        </p>
      </div>
      <div className={styles["login-card"]}>
        <AdminLoginForm />
      </div>
    </section>
  );
}
