"use client";

import { Copy } from "lucide-react";
import { useState } from "react";
import styles from "./checker-dashboard.module.css";

export function CheckerCopy({ label, value }: { label: string; value: string | null }) {
  const [status, setStatus] = useState<"idle" | "copying" | "copied" | "error">("idle");

  async function copy() {
    if (!value) return;
    setStatus("copying");
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className={styles["copy-control"]}>
      <button
        className={styles["secondary-action"]}
        type="button"
        onClick={copy}
        disabled={!value || status === "copying"}
      >
        <Copy size={16} strokeWidth={2} aria-hidden="true" />
        {label}
      </button>
      <span className={styles["copy-status"]} role="status">
        {status === "copied" ? "Copied." : null}
        {status === "copying" ? "Copying…" : null}
        {status === "error" ? "Copy failed. Select and copy the text manually." : null}
      </span>
    </div>
  );
}
