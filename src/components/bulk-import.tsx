"use client";

import { useMemo, useState, type ChangeEvent } from "react";

type PreviewRow = {
  row: number;
  destination: string;
  slug?: string;
  description?: string;
  tags?: string[];
};
type Preview = {
  total: number;
  invalid: number;
  duplicates: number;
  preview: PreviewRow[];
};
type Job = {
  id: string;
  status: string;
  total_rows: number;
  processed_rows: number;
  successful_rows: number;
  failed_rows: number;
  attempt_count: number;
  error_message?: string;
  breakdown?: { result_status: string; count: number }[];
};

function newKey() {
  return crypto.randomUUID().replace(/-/g, "");
}
function delay(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

export function BulkImport() {
  const [urls, setUrls] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const lines = useMemo(
    () =>
      urls
        .split(/\r?\n/)
        .map((value) => value.trim())
        .filter(Boolean),
    [urls],
  );

  function resetPreview() {
    setPreview(null);
    setJob(null);
    setIdempotencyKey(newKey());
    setError("");
  }

  async function makePreview() {
    setBusy(true);
    setError("");
    setPreview(null);
    try {
      if (file) {
        const form = new FormData();
        form.set("file", file);
        const response = await fetch("/api/admin/bulk/preview", {
          method: "POST",
          body: form,
          cache: "no-store",
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Preview failed.");
        setPreview(body as Preview);
      } else {
        if (!lines.length || lines.length > 5_000)
          throw new Error("Paste between 1 and 5,000 URLs.");
        const seen = new Set<string>();
        let duplicates = 0;
        let invalid = 0;
        for (const line of lines) {
          if (!/^https?:\/\//i.test(line)) invalid++;
          const key = line.toLowerCase();
          if (seen.has(key)) duplicates++;
          else seen.add(key);
        }
        setPreview({
          total: lines.length,
          invalid,
          duplicates,
          preview: lines
            .slice(0, 15)
            .map((destination, index) => ({ row: index + 1, destination })),
        });
      }
      setIdempotencyKey(newKey());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Preview failed.");
    } finally {
      setBusy(false);
    }
  }

  async function refreshJob(id: string) {
    const response = await fetch(`/api/admin/bulk/jobs/${id}`, { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Could not refresh job status.");
    setJob(body as Job);
    return body as Job;
  }

  async function processChunks(id: string) {
    setProcessing(true);
    setError("");
    try {
      // Each server request processes at most ten rows. A UI run is capped at
      // twenty chunks so it remains cancellable and does not hold one request open.
      for (let index = 0; index < 20; index++) {
        const response = await fetch(`/api/admin/bulk/jobs/${id}/process`, {
          method: "POST",
          cache: "no-store",
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Import processing failed.");
        const current = await refreshJob(id);
        if (["completed", "failed", "cancelled"].includes(current.status)) return;
        if (body.status === "running") await delay(150);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Import processing failed.");
      try {
        await refreshJob(id);
      } catch {
        /* Keep the original processing error. */
      }
    } finally {
      setProcessing(false);
    }
  }

  async function submit() {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      const key = idempotencyKey || newKey();
      let response: Response;
      if (file) {
        const form = new FormData();
        form.set("file", file);
        form.set("idempotencyKey", key);
        response = await fetch("/api/admin/bulk/jobs", {
          method: "POST",
          body: form,
          cache: "no-store",
        });
      } else {
        response = await fetch("/api/admin/bulk/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idempotencyKey: key, rows: lines }),
          cache: "no-store",
        });
      }
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not create import job.");
      setJob(body.job as Job);
      setIdempotencyKey(key);
      setBusy(false);
      await processChunks(String(body.job.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Import submission failed.");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!job) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/bulk/jobs/${job.id}/cancel`, {
        method: "POST",
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Cancel failed.");
      await refreshJob(job.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Cancel failed.");
    } finally {
      setBusy(false);
    }
  }

  async function retry() {
    if (!job) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/bulk/jobs/${job.id}/retry`, {
        method: "POST",
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Retry failed.");
      await refreshJob(job.id);
      setBusy(false);
      await processChunks(job.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Retry failed.");
    } finally {
      setBusy(false);
    }
  }

  const canProcess = job && ["queued", "running"].includes(job.status) && !processing;
  const retryableRows =
    job?.breakdown
      ?.filter((item) =>
        ["failed", "alias_unavailable", "pending", "processing"].includes(
          item.result_status,
        ),
      )
      .reduce((total, item) => total + item.count, 0) ?? 0;
  const canRetry =
    job &&
    ["completed", "cancelled", "failed"].includes(job.status) &&
    retryableRows > 0;

  return (
    <div className="form-stack">
      <label>
        Paste URLs (one per line)
        <textarea
          rows={7}
          value={urls}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>) => {
            setUrls(event.target.value);
            setFile(null);
            resetPreview();
          }}
          placeholder="https://example.com/one\nhttps://example.com/two"
        />
      </label>
      <label>
        Or import CSV / Excel (.xlsx)
        <input
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            setFile(event.target.files?.[0] ?? null);
            setUrls("");
            resetPreview();
          }}
        />
      </label>
      <div className="actions">
        <button
          className="button secondary"
          type="button"
          disabled={busy || processing || (!file && !lines.length)}
          onClick={() => void makePreview()}
        >
          {busy ? "Working…" : "Preview import"}
        </button>
        <span className="small muted">
          Maximum 5,000 rows · 2 MB per file · admin only
        </span>
      </div>

      {preview && (
        <section className="panel form-stack">
          <h3>Import preview</h3>
          <p>
            {preview.total.toLocaleString()} rows · {preview.invalid.toLocaleString()}{" "}
            invalid URLs · {preview.duplicates.toLocaleString()} duplicate rows
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Destination</th>
                  <th>Alias</th>
                  <th>Description</th>
                  <th>Tags</th>
                </tr>
              </thead>
              <tbody>
                {preview.preview.map((row) => (
                  <tr key={row.row}>
                    <td>{row.row}</td>
                    <td>{row.destination}</td>
                    <td>{row.slug || "Auto"}</td>
                    <td>{row.description || "—"}</td>
                    <td>{row.tags?.join(", ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="button"
            type="button"
            disabled={busy || processing}
            onClick={() => void submit()}
          >
            {busy || processing ? "Submitting…" : "Create import job"}
          </button>
        </section>
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {job && (
        <section className="panel form-stack" aria-live="polite">
          <div className="list-heading">
            <h3>Import job</h3>
            <span className="pill">{job.status}</span>
          </div>
          <p>
            <strong>{job.processed_rows.toLocaleString()}</strong> /{" "}
            {job.total_rows.toLocaleString()} rows processed ·{" "}
            {job.successful_rows.toLocaleString()} created ·{" "}
            {job.failed_rows.toLocaleString()} failed
          </p>
          <progress
            max={Math.max(1, job.total_rows)}
            value={job.processed_rows}
            aria-label="Import progress"
          />
          {job.error_message && <p className="error">{job.error_message}</p>}
          {job.breakdown?.length ? (
            <p className="small muted">
              {job.breakdown
                .map((item) => `${item.result_status}: ${item.count}`)
                .join(" · ")}
            </p>
          ) : null}
          <div className="actions">
            {canProcess && (
              <button
                className="button"
                type="button"
                disabled={busy}
                onClick={() => void processChunks(job.id)}
              >
                {processing ? "Processing…" : "Continue processing"}
              </button>
            )}
            {["queued", "running"].includes(job.status) && (
              <button
                className="button secondary"
                type="button"
                disabled={busy}
                onClick={() => void cancel()}
              >
                Cancel job
              </button>
            )}
            {canRetry && (
              <button
                className="button secondary"
                type="button"
                disabled={busy || processing}
                onClick={() => void retry()}
              >
                Retry transient failures
              </button>
            )}
            <a
              className="button secondary"
              href={`/api/admin/bulk/jobs/${job.id}/failed.csv`}
            >
              Export failed rows CSV
            </a>
          </div>
        </section>
      )}
    </div>
  );
}
