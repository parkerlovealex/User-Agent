"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function PasswordGate({ slug }: { slug: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/shortlink/password", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, password }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Password verification failed.");
      setPassword("");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Password verification failed.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="form-stack" onSubmit={submit} aria-label="Password-protected link">
      <p>This link is password protected. Enter the password to continue.</p>
      <label>
        Link password
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          maxLength={128}
          required
        />
      </label>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
      <button className="button" disabled={busy || !password}>
        {busy ? "Checking…" : "Unlock link"}
      </button>
    </form>
  );
}
