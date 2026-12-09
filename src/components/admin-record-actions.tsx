"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import styles from "./admin.module.css";

type AdminRecordActionsProps = { recordId: string };

export function AdminRecordActions({ recordId }: AdminRecordActionsProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function removeRecord() {
    if (!window.confirm("Delete this visitor session and its page-view history?"))
      return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/records/${recordId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const result: unknown = await response.json();
        const message =
          typeof result === "object" && result !== null && "error" in result
            ? String(result.error)
            : "The record could not be deleted.";
        throw new Error(message);
      }
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "The record could not be deleted.",
      );
      setPending(false);
    }
  }

  return (
    <div className={styles["record-actions"]}>
      <button
        className={`${styles["admin-button"]} ${styles["secondary-button"]}`}
        type="button"
        onClick={removeRecord}
        disabled={pending}
        aria-label="Delete visitor session"
      >
        <Trash2 size={16} aria-hidden="true" />
        {pending ? "Deleting" : "Delete record"}
      </button>
      {error ? (
        <span className={styles["record-error"]} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
