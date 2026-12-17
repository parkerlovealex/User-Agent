"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { mutate } from "./actions";

export function AbuseReportActions({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function act(action: "review" | "dismiss" | "disable") {
    const prompt =
      action === "disable"
        ? "Disable this Smartlink immediately and mark the report reviewed?"
        : action === "dismiss"
          ? "Dismiss this abuse report?"
          : "Mark this abuse report as reviewed?";
    if (!window.confirm(prompt)) return;
    setBusy(true);
    setError("");
    try {
      // Disabling is a distinct destructive operation, not a generic report
      // status PATCH. Keep the UI wired to the dedicated POST endpoint so the
      // exact action exercised by the browser workflow is unambiguous.
      if (action === "disable") {
        await mutate(`/api/admin/reports/${id}/disable`, "POST");
      } else {
        await mutate(`/api/admin/reports/${id}`, "PATCH", { action });
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The action failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="report-actions">
      <button
        type="button"
        className="button secondary compact"
        disabled={busy}
        onClick={() => act("review")}
      >
        Mark reviewed
      </button>
      <button
        type="button"
        className="button secondary compact"
        disabled={busy}
        onClick={() => act("dismiss")}
      >
        Dismiss
      </button>
      <button
        type="button"
        className="button danger compact"
        disabled={busy}
        onClick={() => act("disable")}
      >
        Disable link
      </button>
      <span className="small muted" role="status" aria-live="polite">
        {busy ? "Updating report…" : ""}
      </span>
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
