"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil } from "lucide-react";
import { mutate } from "./actions";
type Editable = {
  id: string;
  name: string;
  destination_url: string;
  fallback_url: string;
  status: string;
  source?: "admin_created" | "public_shortener";
  destination_type?: string;
  external_fallback_url?: string | null;
};
export function LinkEditor({ link }: { link?: Editable }) {
  const router = useRouter();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    if (!f.get("slug")) f.delete("slug");
    setBusy(true);
    setError("");
    try {
      await mutate(
        link ? `/api/admin/smartlinks/${link.id}` : "/api/admin/smartlinks",
        link ? "PATCH" : "POST",
        Object.fromEntries(f.entries()),
      );
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!open)
    return (
      <button
        className={link ? "button secondary compact" : "button"}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        {link ? <Pencil size={16} /> : <Plus size={16} />}{" "}
        {link ? "Edit" : "Create Smartlink"}
      </button>
    );
  return (
    <form
      className="editor form-stack"
      aria-label={link ? "Edit Smartlink" : "Create Smartlink"}
      onSubmit={save}
    >
      <label>
        Smartlink name
        <input name="name" required maxLength={120} defaultValue={link?.name} />
      </label>
      {!link && (
        <label>
          Custom slug (optional)
          <input
            name="slug"
            maxLength={32}
            pattern="[A-Za-z0-9_\-]{1,32}"
            placeholder="Generated when left blank"
          />
        </label>
      )}
      <label>
        Canonical HTTPS destination
        <input
          type={link?.source === "public_shortener" ? "text" : "url"}
          name="destination_url"
          required
          maxLength={link?.source === "public_shortener" ? 4096 : 2048}
          defaultValue={link?.destination_url}
          placeholder={
            link?.source === "public_shortener"
              ? "https://example.com/canonical-destination"
              : "https://example.com/landing"
          }
        />
      </label>
      {link?.source !== "public_shortener" && (
        <label>
          Browser / cancel destination
          <input
            type="url"
            name="fallback_url"
            required
            maxLength={2048}
            defaultValue={link?.fallback_url ?? link?.destination_url}
            placeholder="https://example.com/cancelled"
          />
        </label>
      )}
      {link?.source === "public_shortener" && link.destination_type !== "web" ? (
        <label>
          Browser fallback (optional)
          <input
            type="url"
            name="external_fallback_url"
            maxLength={2048}
            defaultValue={link.external_fallback_url ?? ""}
            placeholder="https://example.com/fallback"
          />
        </label>
      ) : null}
      {link?.source === "public_shortener" && link.destination_type === "web" ? (
        <p className="small muted">
          Public web links keep their existing notice and cancellation behavior.
        </p>
      ) : null}
      {link ? (
        <label>
          Destination change reason (optional)
          <input
            name="reason"
            maxLength={500}
            placeholder="Why is this destination changing?"
          />
        </label>
      ) : null}
      <label>
        Status
        <select name="status" defaultValue={link?.status ?? "active"}>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="actions">
        <button className="button" disabled={busy}>
          {busy ? "Saving…" : "Save Smartlink"}
        </button>
        <button
          className="button secondary"
          type="button"
          disabled={busy}
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
