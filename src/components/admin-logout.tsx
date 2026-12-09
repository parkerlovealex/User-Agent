"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import styles from "./admin.module.css";

export function AdminLogout() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/logout", { method: "POST" });
      if (!response.ok) throw new Error("Sign-out failed. Please retry.");
      router.replace("/admin/login");
      router.refresh();
    } catch {
      setError("Sign-out failed. Please retry.");
      setPending(false);
    }
  }

  return (
    <div>
      <button
        className={`${styles["admin-button"]} ${styles["secondary-button"]}`}
        type="button"
        onClick={signOut}
        disabled={pending}
      >
        <LogOut size={16} aria-hidden="true" />
        {pending ? "Signing out" : "Sign out"}
      </button>
      {error ? (
        <p className={styles["record-error"]} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
