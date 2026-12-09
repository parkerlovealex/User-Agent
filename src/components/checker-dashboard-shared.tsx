import type { DetectionSignal } from "@/lib/collection-types";
import styles from "./checker-dashboard.module.css";

export function display(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === ""
    ? "Not available"
    : String(value);
}

export function confidenceLabel(value: number): string {
  if (value >= 85) return `High (${value}/100)`;
  if (value >= 60) return `Moderate (${value}/100)`;
  if (value > 0) return `Limited (${value}/100)`;
  return "Not detected";
}

export function sourceLabel(source: DetectionSignal["source"]): string {
  if (source === "combined") return "User-Agent and Client Hints";
  if (source === "client-hints") return "Client Hints";
  if (source === "user-agent") return "User-Agent";
  return "Not available";
}

export function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.detail}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function DetailList({
  entries,
}: {
  entries: ReadonlyArray<readonly [string, string]>;
}) {
  return (
    <dl className={styles.details}>
      {entries.map(([label, value]) => (
        <Detail key={label} label={label} value={value} />
      ))}
    </dl>
  );
}
