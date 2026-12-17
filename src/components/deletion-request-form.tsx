"use client";
import { useState, type FormEvent } from "react";

export function DeletionRequestForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setResult("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const response = await fetch("/api/privacy/deletion-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(form.get("email") ?? ""),
          note: String(form.get("note") ?? ""),
        }),
      });
      const body: unknown = await response.json();
      if (!response.ok)
        throw new Error(
          typeof body === "object" && body !== null && "error" in body
            ? String(body.error)
            : "Request failed.",
        );
      setResult(
        typeof body === "object" && body !== null && "message" in body
          ? String(body.message)
          : "Your request was submitted.",
      );
      formElement.reset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel form-stack" onSubmit={submit}>
      <label>
        Contact email
        <input
          type="email"
          name="email"
          maxLength={254}
          required
          autoComplete="email"
        />
      </label>
      <label>
        Details (optional)
        <textarea
          name="note"
          rows={4}
          maxLength={500}
          placeholder="Describe the relevant Smartlink or approximate visit date if you know it."
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {result && <p role="status">{result}</p>}
      <button className="button" disabled={busy}>
        {busy ? "Submitting…" : "Submit deletion request"}
      </button>
      <p className="small muted">
        Requests are reviewed by the administrator. A request without a browser cookie
        locator is not automatically matched to another visitor records.
      </p>
    </form>
  );
}
