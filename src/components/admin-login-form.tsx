"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import styles from "./admin-login.module.css";

export function AdminLoginForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const website = String(form.get("website") ?? "");
    const otp = String(form.get("otp") ?? "");

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, website, otp }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" && result !== null && "error" in result
            ? String(result.error)
            : "Sign-in failed. Please retry.";
        throw new Error(message);
      }
      router.replace("/admin");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Sign-in failed. Please retry.",
      );
      setPending(false);
    }
  }

  return (
    <form
      className={styles.form}
      method="post"
      action="/api/admin/login"
      onSubmit={submit}
    >
      <noscript>Enable JavaScript to sign in.</noscript>
      <input type="hidden" name="website" defaultValue="" />
      {error ? (
        <p className={styles.error} id="admin-login-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className={styles.field}>
        <label htmlFor="admin-email">Owner email</label>
        <input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          aria-describedby={error ? "admin-login-error" : undefined}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor="admin-password">Password</label>
        <input
          id="admin-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          minLength={16}
          maxLength={256}
          aria-describedby={error ? "admin-login-error" : undefined}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor="admin-otp">
          Authenticator code or recovery code (if enabled)
        </label>
        <input
          id="admin-otp"
          name="otp"
          type="text"
          autoComplete="one-time-code"
          maxLength={32}
          placeholder="6-digit code or recovery code"
          aria-describedby={error ? "admin-login-error" : undefined}
        />
      </div>
      <button className={styles.submit} type="submit" disabled={pending}>
        <LockKeyhole size={16} aria-hidden="true" />
        {pending ? "Signing in" : "Sign in"}
      </button>
      <p className={styles.note}>
        Admin access is restricted to the configured owner account.
      </p>
    </form>
  );
}
