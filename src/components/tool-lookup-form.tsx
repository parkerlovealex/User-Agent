"use client";

import { useState, type FormEvent } from "react";
import {
  DNS_TYPES,
  isDnsType,
  normalizeDomain,
  normalizeIp,
  type DnsType,
} from "@/lib/tool-input";
import type { ToolResult } from "@/lib/tool-results";
import { DnsLookupResult, IpLookupResult } from "./tool-results";
import styles from "./tools.module.css";

function validate(kind: "ip" | "dns", target: string, type: DnsType) {
  const normalized =
    kind === "ip" || type === "PTR" ? normalizeIp(target) : normalizeDomain(target);
  return normalized
    ? ""
    : kind === "ip" || type === "PTR"
      ? "Enter a valid IPv4 or IPv6 address."
      : "Enter a public DNS name, without a URL, port or path.";
}

async function requestLookup(
  kind: "ip" | "dns",
  target: string,
  recordType: DnsType,
): Promise<ToolResult> {
  const input =
    kind === "ip"
      ? { kind, target, honeypot: "" }
      : { kind, target, recordType, honeypot: "" };
  const response = await fetch("/api/tools/lookup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    cache: "no-store",
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(12000),
  });
  const data: unknown = await response.json();
  if (!response.ok) {
    throw new Error(
      typeof data === "object" &&
        data !== null &&
        "error" in data &&
        typeof data.error === "string"
        ? data.error
        : "Lookup failed. Please retry.",
    );
  }
  if (
    typeof data !== "object" ||
    data === null ||
    !("kind" in data) ||
    data.kind !== kind
  )
    throw new Error("Invalid lookup response.");
  return data as ToolResult;
}

export function ToolLookupForm({ kind }: { kind: "ip" | "dns" }) {
  const [target, setTarget] = useState("");
  const [recordType, setRecordType] = useState<DnsType>("A");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ToolResult | null>(null);
  const ip = kind === "ip" || recordType === "PTR";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setResult(null);
    const invalid = validate(kind, target, recordType);
    setError(invalid);
    if (invalid) return;
    setPending(true);
    try {
      setResult(await requestLookup(kind, target, recordType));
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Lookup failed. Please retry.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <form className={styles.panel} onSubmit={submit} noValidate aria-busy={pending}>
        {kind === "dns" && (
          <div className={styles.field}>
            <label htmlFor="dns-type">Record type</label>
            <select
              id="dns-type"
              value={recordType}
              disabled={pending}
              onChange={(event) => {
                if (isDnsType(event.target.value)) setRecordType(event.target.value);
                setError("");
                setResult(null);
              }}
            >
              {DNS_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className={styles.field}>
          <label htmlFor="lookup-target">{ip ? "Public IP address" : "DNS name"}</label>
          <input
            id="lookup-target"
            value={target}
            disabled={pending}
            onChange={(event) => {
              setTarget(event.target.value);
              setError("");
              setResult(null);
            }}
            onBlur={() => {
              if (target) setError(validate(kind, target, recordType));
            }}
            maxLength={254}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            aria-invalid={Boolean(error)}
            aria-describedby="lookup-help lookup-error"
          />
          <p id="lookup-help" className={styles.note}>
            {ip
              ? "IPv4 or IPv6. Private and reserved addresses are not sent."
              : "Enter a domain such as example.com, or an ASCII punycode name. PTR accepts a public IP address."}
          </p>
        </div>
        <p id="lookup-error" className={styles.error} role="alert">
          {error}
        </p>
        <button className={styles.button} type="submit" disabled={pending}>
          {pending ? "Looking up…" : kind === "ip" ? "Look up IP" : "Look up DNS"}
        </button>
      </form>
      {pending && (
        <p className={styles.panel} role="status">
          Waiting for lookup results…
        </p>
      )}
      {result?.kind === "ip" && <IpLookupResult result={result} />}
      {result?.kind === "dns" && <DnsLookupResult result={result} />}
    </>
  );
}
