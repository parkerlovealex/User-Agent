"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
export function BulkLinkToolbar({ view }: { view: "active" | "archived" | "recycle" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const ids = data.getAll("linkId").map(String);
    if (!ids.length) {
      setError("Select at least one Smartlink.");
      return;
    }
    const action = String(data.get("action") || "");
    const changes: Record<string, unknown> = {};
    if (data.get("status")) changes.status = data.get("status");
    if (data.get("expiresAt")) {
      changes.expiresAt = new Date(String(data.get("expiresAt"))).toISOString();
      changes.expiresTimezone = timezone;
    }
    if (data.get("maxVisits")) changes.maxVisits = Number(data.get("maxVisits"));
    if (data.get("maxCompletedVisits"))
      changes.maxCompletedVisits = Number(data.get("maxCompletedVisits"));
    if (data.get("singleUse")) changes.singleUse = data.get("singleUse") === "true";
    if (data.get("folderName") !== null && String(data.get("folderName")).trim())
      changes.folderName = String(data.get("folderName")).trim();
    if (data.get("tags") !== null && String(data.get("tags")).trim())
      changes.tags = String(data.get("tags"))
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/smartlinks/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action ? { ids, action } : { ids, changes }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Bulk update failed.");
      setMessage(`${result.updated} Smartlink(s) updated.`);
      form.reset();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Bulk update failed.");
    } finally {
      setBusy(false);
    }
  }
  const actions =
    view === "recycle"
      ? [{ value: "restore_recycle", label: "Restore selected" }]
      : view === "archived"
        ? [
            { value: "restore_archive", label: "Restore selected" },
            { value: "recycle", label: "Move to recycle bin" },
          ]
        : [
            { value: "activate", label: "Activate" },
            { value: "deactivate", label: "Deactivate" },
            { value: "archive", label: "Archive" },
            { value: "recycle", label: "Move to recycle bin" },
            { value: "favorite", label: "Favourite" },
            { value: "unfavorite", label: "Unfavourite" },
            { value: "pin", label: "Pin" },
            { value: "unpin", label: "Unpin" },
          ];
  return (
    <form id="bulk-links" className="panel bulk-link-toolbar" onSubmit={submit}>
      <div className="list-heading">
        <strong>Bulk management</strong>
        <span className="small muted">Select links using the checkboxes below</span>
      </div>
      <div className="actions wrap">
        <label>
          Action
          <select name="action" defaultValue="">
            <option value="">Edit selected fields…</option>
            {actions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        {view !== "recycle" ? (
          <>
            <label>
              Status
              <select name="status" defaultValue="">
                <option value="">No change</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label>
              Expire at
              <input name="expiresAt" type="datetime-local" />
            </label>
            <label>
              Max openings
              <input
                name="maxVisits"
                type="number"
                min="1"
                max="10000000"
                placeholder="No change"
              />
            </label>
            <label>
              Max completed
              <input
                name="maxCompletedVisits"
                type="number"
                min="1"
                max="10000000"
                placeholder="No change"
              />
            </label>
            <label>
              Single-use
              <select name="singleUse" defaultValue="">
                <option value="">No change</option>
                <option value="true">Enable</option>
                <option value="false">Disable</option>
              </select>
            </label>
            <label>
              Folder
              <input name="folderName" maxLength={80} placeholder="Folder name" />
            </label>
            <label>
              Tags
              <input name="tags" maxLength={800} placeholder="tag1, tag2" />
            </label>
          </>
        ) : null}
        <button className="button compact" disabled={busy}>
          {busy ? "Applying…" : "Apply to selected"}
        </button>
      </div>
      {message ? (
        <p role="status" className="success">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
    </form>
  );
}
