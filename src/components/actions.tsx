"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Check, Trash2 } from "lucide-react";
export async function mutate(path: string, method: string, data?: unknown) {
  const response = await fetch(path, {
    method,
    ...(data === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error ?? "The change could not be saved.");
  }
  return response;
}
export function CopyValue({
  value,
  label = "Copy",
  iconOnly = false,
}: {
  value: string;
  label?: string;
  iconOnly?: boolean;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }
  const caption =
    status === "copied" ? "Copied" : status === "failed" ? "Copy failed" : label;
  return (
    <>
      <button
        type="button"
        className={iconOnly ? "icon-button" : "button secondary compact"}
        title={caption}
        aria-label={caption}
        onClick={copy}
      >
        {status === "copied" ? <Check size={15} /> : <Copy size={15} />}
        <span className={iconOnly ? "sr-only" : ""} aria-live="polite">
          {caption}
        </span>
      </button>
      {status === "failed" && (
        <label>
          Copy manually
          <textarea
            readOnly
            rows={2}
            value={value}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </>
  );
}
export function DeleteButton({
  path,
  message,
  returnTo,
}: {
  path: string;
  message: string;
  returnTo?: "/admin/records" | "/admin/devices";
}) {
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const router = useRouter();
  async function remove() {
    if (!window.confirm(message)) return;
    setPending(true);
    setError("");
    try {
      await mutate(path, "DELETE", { confirm: path.split("/").at(-1) });
      if (returnTo) router.replace(returnTo);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setPending(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="button danger compact"
        disabled={pending}
        onClick={remove}
      >
        <Trash2 size={15} />
        Delete
      </button>
      {error && (
        <span role="alert" className="error">
          {error}
        </span>
      )}
    </>
  );
}
