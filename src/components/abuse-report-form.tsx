"use client";

import { useState, type FormEvent } from "react";

export function AbuseReportForm({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const response = await fetch("/api/shortener/report", {
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          reason: form.get("reason"),
          details: form.get("details"),
        }),
      });
      const result = (await response.json().catch(() => null)) as {
        error?: string;
        submitted?: boolean;
      } | null;
      if (!response.ok)
        throw new Error(result?.error ?? "The report could not be submitted.");
      setMessage("Thank you. The report has been submitted for review.");
      formElement.reset();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "The report could not be submitted.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="abuse-report">
      <button
        className="text-button"
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          setMessage("");
        }}
      >
        {open ? "Close report form" : "Report this link"}
      </button>
      {open && (
        <form className="form-stack" onSubmit={submit}>
          <label htmlFor="abuse-reason">Reason</label>
          <select id="abuse-reason" name="reason" required defaultValue="phishing">
            <option value="phishing">Phishing</option>
            <option value="malware">Malware</option>
            <option value="spam">Spam</option>
            <option value="impersonation">Impersonation</option>
            <option value="other">Other</option>
          </select>
          <label htmlFor="abuse-details">Additional details (optional)</label>
          <textarea
            id="abuse-details"
            name="details"
            rows={3}
            maxLength={500}
            placeholder="Describe the issue. Do not include personal information."
          />
          <button className="button secondary" type="submit" disabled={busy}>
            {busy ? "Submitting…" : "Submit report"}
          </button>
        </form>
      )}
      {message && (
        <p className="small" role="status" aria-live="polite">
          {message}
        </p>
      )}
    </section>
  );
}
