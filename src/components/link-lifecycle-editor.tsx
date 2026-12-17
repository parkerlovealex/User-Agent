"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { mutate } from "./actions";

type LifecycleEvent = {
  id: string | number;
  action: string;
  detail: unknown;
  actor_email: string;
  created_at: string | Date;
};
type Revision = {
  id: string | number;
  revision_number: number;
  previous_destination: string;
  new_destination: string;
  actor_email: string;
  reason: string;
  created_at: string | Date;
};
type LinkData = {
  id: string;
  expires_at?: string | Date | null;
  expires_timezone?: string;
  expiration_message?: string;
  expired_destination?: string | null;
  scheduled_start_at?: string | Date | null;
  scheduled_end_at?: string | Date | null;
  scheduled_timezone?: string;
  max_visits?: number | null;
  max_completed_visits?: number | null;
  usage_limit_destination?: string | null;
  usage_limit_message?: string;
  password_protected?: boolean;
  single_use?: boolean;
  is_favorite?: boolean;
  is_pinned?: boolean;
  folder_name?: string | null;
  tags?: string[] | string;
  private_notes?: string;
  deleted_at?: string | Date | null;
  archived_at?: string | Date | null;
};
function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}
function localDateTime(value?: string | Date | null, timeZone = "UTC") {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    const p = zonedParts(date, timeZone);
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  } catch {
    return "";
  }
}
function isoDateTime(value: FormDataEntryValue | null, timeZone: string) {
  if (typeof value !== "string" || !value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Enter a valid date and time.");
  const [, y, m, d, h, min] = match;
  const target = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(h), Number(min));
  let candidate = target;
  for (let i = 0; i < 3; i++) {
    const p = zonedParts(new Date(candidate), timeZone);
    const represented = Date.UTC(
      Number(p.year),
      Number(p.month) - 1,
      Number(p.day),
      Number(p.hour),
      Number(p.minute),
    );
    candidate += target - represented;
  }
  const verified = zonedParts(new Date(candidate), timeZone);
  if (
    verified.year !== y ||
    verified.month !== m ||
    verified.day !== d ||
    verified.hour !== h ||
    verified.minute !== min
  )
    throw new Error(
      "That local time does not exist in the selected timezone because of a clock change.",
    );
  return new Date(candidate).toISOString();
}
export function LinkLifecycleEditor({
  link,
  revisions,
  events = [],
}: {
  link: LinkData;
  revisions: Revision[];
  events?: LifecycleEvent[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await mutate(`/api/admin/smartlinks/${link.id}/lifecycle`, "PATCH", {
        expiresAt: isoDateTime(
          form.get("expiresAt"),
          String(form.get("expiresTimezone") || tz),
        ),
        expiresTimezone: String(form.get("expiresTimezone") || tz),
        expirationMessage: String(form.get("expirationMessage") || ""),
        expiredDestination: String(form.get("expiredDestination") || "") || null,
        scheduledStartAt: isoDateTime(
          form.get("scheduledStartAt"),
          String(form.get("scheduledTimezone") || tz),
        ),
        scheduledEndAt: isoDateTime(
          form.get("scheduledEndAt"),
          String(form.get("scheduledTimezone") || tz),
        ),
        scheduledTimezone: String(form.get("scheduledTimezone") || tz),
        maxVisits: form.get("maxVisits") ? Number(form.get("maxVisits")) : null,
        maxCompletedVisits: form.get("maxCompletedVisits")
          ? Number(form.get("maxCompletedVisits"))
          : null,
        usageLimitDestination: String(form.get("usageLimitDestination") || "") || null,
        usageLimitMessage: String(form.get("usageLimitMessage") || ""),
        password: String(form.get("password") || "") || undefined,
        clearPassword: form.get("clearPassword") === "on",
        singleUse: form.get("singleUse") === "on",
        isFavorite: form.get("isFavorite") === "on",
        isPinned: form.get("isPinned") === "on",
        folderName: String(form.get("folderName") || "").trim() || null,
        tags: String(form.get("tags") || "")
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        privateNotes: String(form.get("privateNotes") || ""),
      });
      setMessage("Lifecycle settings saved.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save settings.");
    } finally {
      setBusy(false);
    }
  }
  async function state(action: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (
        action === "permanent_delete" &&
        !window.confirm(
          "Permanently delete this recycled link and its visit records? This cannot be undone.",
        )
      )
        return;
      if (
        action === "recycle" &&
        !window.confirm(
          "Move this link to the recycle bin? It will stop resolving publicly.",
        )
      )
        return;
      await mutate(`/api/admin/smartlinks/${link.id}/state`, "POST", { action });
      setMessage(action.replaceAll("_", " ") + " completed.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }
  async function rollback(revisionId: string | number) {
    if (
      !window.confirm(
        "Roll back the destination to this revision? A new history entry will be created.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await mutate(`/api/admin/smartlinks/${link.id}/rollback`, "POST", {
        revisionId: Number(revisionId),
      });
      setMessage(
        "Destination rolled back. Existing opening tokens have been invalidated.",
      );
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Rollback failed.");
    } finally {
      setBusy(false);
    }
  }
  const tags = Array.isArray(link.tags)
    ? link.tags.join(", ")
    : typeof link.tags === "string"
      ? link.tags
      : "";
  const expiresTz = link.expires_timezone || tz;
  const scheduleTz = link.scheduled_timezone || tz;
  return (
    <details className="lifecycle-details">
      <summary>Lifecycle, access &amp; history</summary>
      <form className="form-stack lifecycle-form" onSubmit={save}>
        <div className="form-grid">
          <label>
            Expiration date &amp; time
            <input
              type="datetime-local"
              name="expiresAt"
              defaultValue={localDateTime(link.expires_at, expiresTz)}
            />
          </label>
          <label>
            Expiration timezone
            <input name="expiresTimezone" defaultValue={expiresTz} maxLength={80} />
          </label>
          <label>
            Expired-link destination
            <input
              type="url"
              name="expiredDestination"
              defaultValue={link.expired_destination || ""}
              placeholder="Optional HTTPS destination"
            />
          </label>
          <label>
            Expiration message
            <input
              name="expirationMessage"
              maxLength={500}
              defaultValue={link.expiration_message || ""}
            />
          </label>
          <label>
            Scheduled start
            <input
              type="datetime-local"
              name="scheduledStartAt"
              defaultValue={localDateTime(link.scheduled_start_at, scheduleTz)}
            />
          </label>
          <label>
            Scheduled end
            <input
              type="datetime-local"
              name="scheduledEndAt"
              defaultValue={localDateTime(link.scheduled_end_at, scheduleTz)}
            />
          </label>
          <label>
            Schedule timezone
            <input name="scheduledTimezone" defaultValue={scheduleTz} maxLength={80} />
          </label>
          <label>
            Maximum completed countdowns
            <input
              type="number"
              name="maxVisits"
              min="1"
              max="10000000"
              defaultValue={link.max_visits ?? ""}
              placeholder="Unlimited"
            />
          </label>
          <label>
            Maximum completed visits
            <input
              type="number"
              name="maxCompletedVisits"
              min="1"
              max="10000000"
              defaultValue={link.max_completed_visits ?? ""}
              placeholder="Unlimited"
            />
          </label>
          <label>
            Usage-limit destination
            <input
              type="url"
              name="usageLimitDestination"
              defaultValue={link.usage_limit_destination || ""}
              placeholder="Optional HTTPS destination"
            />
          </label>
          <label>
            Usage-limit message
            <input
              name="usageLimitMessage"
              maxLength={500}
              defaultValue={link.usage_limit_message || ""}
            />
          </label>
          <label>
            New password (8–128 characters)
            <input
              type="password"
              name="password"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              placeholder={
                link.password_protected
                  ? "Leave blank to keep current password"
                  : "No password set"
              }
            />
          </label>
          <label>
            Folder
            <input
              name="folderName"
              maxLength={80}
              defaultValue={link.folder_name || ""}
              placeholder="e.g. Campaigns"
            />
          </label>
          <label>
            Tags (comma-separated)
            <input
              name="tags"
              maxLength={800}
              defaultValue={tags}
              placeholder="launch, social, partner"
            />
          </label>
        </div>
        <label>
          Private admin notes
          <textarea
            name="privateNotes"
            rows={3}
            maxLength={2000}
            defaultValue={link.private_notes || ""}
          />
        </label>
        <div className="actions wrap">
          <label className="inline-check">
            <input
              type="checkbox"
              name="singleUse"
              defaultChecked={link.single_use || false}
            />{" "}
            Single-use (first completed visit redeems)
          </label>
          <label className="inline-check">
            <input
              type="checkbox"
              name="isFavorite"
              defaultChecked={link.is_favorite || false}
            />{" "}
            Favourite
          </label>
          <label className="inline-check">
            <input
              type="checkbox"
              name="isPinned"
              defaultChecked={link.is_pinned || false}
            />{" "}
            Pinned
          </label>
          {link.password_protected ? (
            <label className="inline-check">
              <input type="checkbox" name="clearPassword" /> Remove password
            </label>
          ) : null}
        </div>
        <p className="small muted">
          When collection is enabled, notice openings are counted only after an explicit
          Open in app or Open in browser choice. Automatic navigation, Cancel and tab
          close before an explicit choice are unrecorded. Completed visits count only
          after an accepted collection record commits; there is no automatic or
          server-only fallback. A single-use link is redeemed by the first completed
          visit.
        </p>
        <div className="actions">
          <button className="button" disabled={busy || Boolean(link.deleted_at)}>
            {link.deleted_at
              ? "Restore before editing"
              : busy
                ? "Saving…"
                : "Save lifecycle settings"}
          </button>
          {!link.deleted_at ? (
            <>
              <button
                type="button"
                className="button secondary compact"
                disabled={busy}
                onClick={() => void state(link.is_favorite ? "unfavorite" : "favorite")}
              >
                {link.is_favorite ? "Unfavourite" : "Favourite"}
              </button>
              <button
                type="button"
                className="button secondary compact"
                disabled={busy}
                onClick={() => void state(link.is_pinned ? "unpin" : "pin")}
              >
                {link.is_pinned ? "Unpin" : "Pin"}
              </button>
              {link.archived_at ? (
                <button
                  type="button"
                  className="button secondary compact"
                  disabled={busy}
                  onClick={() => void state("restore_archive")}
                >
                  Restore archive
                </button>
              ) : (
                <button
                  type="button"
                  className="button secondary compact"
                  disabled={busy}
                  onClick={() => void state("archive")}
                >
                  Archive
                </button>
              )}
              <button
                type="button"
                className="button danger compact"
                disabled={busy}
                onClick={() => void state("recycle")}
              >
                Move to recycle bin
              </button>
              <button
                type="button"
                className="button secondary compact"
                disabled={busy}
                onClick={() => void state("duplicate")}
              >
                Duplicate
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="button secondary compact"
                disabled={busy}
                onClick={() => void state("restore_recycle")}
              >
                Restore from recycle bin
              </button>
              <button
                type="button"
                className="button danger compact"
                disabled={busy}
                onClick={() => void state("permanent_delete")}
              >
                Permanently delete
              </button>
            </>
          )}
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
      <div className="revision-list">
        <h4>Destination history</h4>
        {revisions.length ? (
          revisions.map((revision) => (
            <div className="revision-row" key={String(revision.id)}>
              <div>
                <strong>Revision {revision.revision_number}</strong>
                <span className="small muted">
                  {new Date(revision.created_at).toLocaleString()} ·{" "}
                  {revision.actor_email}
                </span>
                <p className="small">
                  {revision.previous_destination} → {revision.new_destination}
                </p>
              </div>
              {!link.deleted_at ? (
                <button
                  type="button"
                  className="button secondary compact"
                  disabled={busy}
                  onClick={() => void rollback(revision.id)}
                >
                  Roll back
                </button>
              ) : null}
            </div>
          ))
        ) : (
          <p className="small muted">No destination changes recorded yet.</p>
        )}
      </div>
      <div className="revision-list">
        <h4>Lifecycle history</h4>
        {events.length ? (
          events.map((event) => (
            <div className="revision-row" key={String(event.id)}>
              <div>
                <strong>{event.action.replaceAll("_", " ")}</strong>
                <span className="small muted">
                  {new Date(event.created_at).toLocaleString()} · {event.actor_email}
                </span>
              </div>
            </div>
          ))
        ) : (
          <p className="small muted">No lifecycle events recorded.</p>
        )}
      </div>
    </details>
  );
}
