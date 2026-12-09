"use client";

import { useEffect, useRef, useState } from "react";
import {
  gatherLocalCandidates,
  readPrivacySignals,
  type IceResult,
  type PrivacySignals,
} from "@/lib/privacy-diagnostics";
import { ToolFields } from "./tool-results";
import styles from "./tools.module.css";

const STATUS: Record<IceResult["status"], string> = {
  complete: "Gathering completed",
  timeout: "Timed out — partial observations only",
  unsupported: "WebRTC API unavailable",
  failed: "Gathering failed — result inconclusive",
  cancelled: "Test cancelled",
};

function CandidateResults({
  result,
  running,
}: {
  result: IceResult | null;
  running: boolean;
}) {
  return (
    <section className={styles.panel} aria-labelledby="ice-title">
      <h2 id="ice-title">WebRTC candidate observations</h2>
      <p id="ice-status">
        {running
          ? "Gathering in progress"
          : result
            ? STATUS[result.status]
            : "Not tested"}
      </p>
      {result && result.candidates.length > 0 && (
        <ul className={styles.answers}>
          {result.candidates.map((candidate) => (
            <li key={`${candidate.kind}:${candidate.address}`}>
              <ToolFields
                fields={[
                  ["Candidate type", candidate.kind],
                  ["Exposed address or name", candidate.address],
                ]}
              />
            </li>
          ))}
        </ul>
      )}
      {result?.status === "complete" && result.candidates.length === 0 && (
        <p>
          No displayable candidates were observed. This does not prove that addresses
          are hidden in other WebRTC sessions.
        </p>
      )}
      {result?.truncated && <p>Display limited to 32 distinct candidates.</p>}
      <p className={styles.note}>
        A host candidate or multicast DNS name describes a browser-exposed connection
        candidate, not a confirmed public IP leak.
      </p>
    </section>
  );
}

function BrowserSignals({ signals }: { signals: PrivacySignals | null }) {
  return (
    <section className={styles.panel} aria-labelledby="signals-title">
      <h2 id="signals-title">Browser privacy signals</h2>
      <ToolFields
        fields={[
          ["Secure context", signals?.secureContext ?? "Not tested"],
          ["Cookie support reported by browser", signals?.cookies ?? "Not tested"],
          ["Do Not Track", signals?.doNotTrack ?? "Not tested"],
          ["Global Privacy Control", signals?.globalPrivacyControl ?? "Not tested"],
        ]}
      />
      <p className={styles.note}>
        These settings are browser-reported indicators, not proof that websites honor
        them.
      </p>
    </section>
  );
}

export function PrivacyDiagnostics() {
  const current = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<IceResult | null>(null);
  const [signals, setSignals] = useState<PrivacySignals | null>(null);
  useEffect(
    () => () => {
      const active = current.current;
      current.current = null;
      active?.abort();
    },
    [],
  );

  async function run() {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setRunning(true);
    setResult(null);
    setSignals(null);
    try {
      setSignals(readPrivacySignals());
      const next = await gatherLocalCandidates(controller.signal);
      if (current.current === controller) setResult(next);
    } catch {
      if (current.current === controller)
        setResult({ status: "failed", candidates: [], truncated: false });
    } finally {
      if (current.current === controller) {
        current.current = null;
        setRunning(false);
      }
    }
  }

  return (
    <>
      <section className={styles.panel} aria-labelledby="diagnostic-title">
        <h2 id="diagnostic-title">Run local diagnostics</h2>
        <p>
          Only start if you want to inspect connection candidates and browser settings.
          No camera or microphone access, remote peer, STUN or TURN server is used.
          Browser networking may still use local multicast DNS.
        </p>
        <button
          className={styles.button}
          type="button"
          onClick={running ? () => current.current?.abort() : run}
        >
          {running ? "Cancel test" : "Run privacy diagnostics"}
        </button>
        <p role="status" id="privacy-test-status">
          {running
            ? "Testing (up to five seconds for candidate gathering)."
            : result
              ? STATUS[result.status]
              : "Not tested"}
        </p>
      </section>
      <BrowserSignals signals={signals} />
      <CandidateResults result={result} running={running} />
      <section className={styles.panel} aria-labelledby="limits-title">
        <h2 id="limits-title">Tests requiring external infrastructure</h2>
        <ToolFields
          fields={[
            ["DNS resolver leak", "Not tested"],
            ["Public WebRTC egress / VPN bypass", "Not tested"],
            ["Independent IPv4 / IPv6 egress", "Not tested"],
          ]}
        />
        <p className={styles.note}>
          This tool cannot establish whether a VPN prevents IP or DNS leaks. The
          ordinary checker IP is not a separate WebRTC or DNS observation.
        </p>
      </section>
    </>
  );
}
