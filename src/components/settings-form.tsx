"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { mutate } from "./actions";
import type { Settings } from "@/lib/smartlinks";
export function SettingsForm({ settings }: { settings: Settings }) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      await mutate("/api/admin/settings", "PATCH", {
        notice_extra: String(f.get("extra") ?? ""),
        retention_days: Number(f.get("days")),
        collection_enabled: f.get("enabled") === "on",
      });
      setMessage("Settings saved.");
      router.refresh();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel form-stack" onSubmit={save}>
      <h2>Collection and opening notice</h2>
      <label className="checkbox">
        <input
          type="checkbox"
          name="enabled"
          defaultChecked={settings.collection_enabled}
        />
        Enable device collection during the opening notice
      </label>
      <p className="muted small">
        When paused, active Smartlinks go directly to their fallback URLs.
      </p>
      <label>
        Additional collection notice
        <textarea
          name="extra"
          rows={3}
          maxLength={400}
          defaultValue={settings.notice_extra}
        />
      </label>
      <p className="muted small">
        This additional note appears on the Privacy Policy page.
      </p>
      <label>
        Retention period (days)
        <input
          name="days"
          type="number"
          required
          min={1}
          max={365}
          defaultValue={settings.retention_days}
        />
      </label>
      <p className="muted small">
        Shorter periods also apply to existing records. Longer periods apply to future
        records.
      </p>
      <div>
        <button className="button" disabled={busy}>
          {busy ? "Saving…" : "Save settings"}
        </button>
      </div>
      <span role="status">{message}</span>
    </form>
  );
}
export function RevokeOthers() {
  const [message, setMessage] = useState("");
  async function revoke() {
    try {
      await mutate("/api/admin/sessions", "DELETE");
      setMessage("Other sessions signed out.");
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  return (
    <div className="actions">
      <button className="button secondary compact" onClick={revoke}>
        Sign out other sessions
      </button>
      <span role="status">{message}</span>
    </div>
  );
}
