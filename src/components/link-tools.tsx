"use client";
import { useMemo, useState, type ChangeEvent } from "react";

type Tool =
  | "parse"
  | "clean"
  | "encode"
  | "utm"
  | "agent"
  | "expand"
  | "redirects"
  | "broken"
  | "safety"
  | "open-graph"
  | "ssl";
const remoteTools = new Set<Tool>([
  "expand",
  "redirects",
  "broken",
  "safety",
  "open-graph",
  "ssl",
]);

function parseUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

export function LinkTools() {
  const [tool, setTool] = useState<Tool>("parse");
  const [value, setValue] = useState("");
  const [source, setSource] = useState("");
  const [medium, setMedium] = useState("");
  const [campaign, setCampaign] = useState("");
  const [content, setContent] = useState("");
  const [term, setTerm] = useState("");
  const [remoteResult, setRemoteResult] = useState("");
  const [remoteError, setRemoteError] = useState("");
  const [remoteBusy, setRemoteBusy] = useState(false);
  const parsed = useMemo(() => parseUrl(value.trim()), [value]);
  const output = useMemo(() => {
    if (tool === "parse" && parsed)
      return JSON.stringify(
        {
          protocol: parsed.protocol,
          host: parsed.host,
          port: parsed.port || null,
          path: parsed.pathname,
          query: [...parsed.searchParams.entries()],
          fragment: parsed.hash || null,
        },
        null,
        2,
      );
    if (tool === "clean" && parsed) {
      const copy = new URL(parsed);
      for (const key of [
        "utm_source",
        "utm_medium",
        "utm_campaign",
        "utm_content",
        "utm_term",
        "fbclid",
        "gclid",
      ])
        copy.searchParams.delete(key);
      return copy.href;
    }
    if (tool === "encode") return encodeURIComponent(value);
    if (tool === "utm" && parsed) {
      const copy = new URL(parsed);
      const params = {
        utm_source: source,
        utm_medium: medium,
        utm_campaign: campaign,
        utm_content: content,
        utm_term: term,
      };
      for (const [key, val] of Object.entries(params))
        if (val.trim()) copy.searchParams.set(key, val.trim());
      return copy.href;
    }
    if (tool === "agent") {
      const ua = value;
      const browser =
        /Edg\/([\d.]+)/.exec(ua) ||
        /Chrome\/([\d.]+)/.exec(ua) ||
        /Firefox\/([\d.]+)/.exec(ua) ||
        /Version\/([\d.]+).*Safari/.exec(ua);
      const os =
        /Android ([\d.]+)/.exec(ua) ||
        /iPhone OS ([\d_]+)/.exec(ua) ||
        /Windows NT ([\d.]+)/.exec(ua) ||
        /Mac OS X ([\d_]+)/.exec(ua);
      return JSON.stringify(
        {
          browser: browser?.[0] ?? "Unknown",
          operatingSystem: os?.[0] ?? "Unknown",
          deviceType: /Mobile|Android|iPhone/.test(ua) ? "mobile" : "desktop",
          confidence: "best-effort; user-agent parsing cannot guarantee device model",
        },
        null,
        2,
      );
    }
    return "";
  }, [tool, parsed, value, source, medium, campaign, content, term]);

  async function runRemote() {
    setRemoteBusy(true);
    setRemoteError("");
    setRemoteResult("");
    try {
      const response = await fetch("/api/tools/remote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: tool, url: value.trim() }),
        cache: "no-store",
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" && result !== null && "error" in result
            ? String(result.error)
            : "The remote check failed.";
        throw new Error(message);
      }
      setRemoteResult(JSON.stringify(result, null, 2));
    } catch (error) {
      setRemoteError(
        error instanceof Error ? error.message : "The remote check failed.",
      );
    } finally {
      setRemoteBusy(false);
    }
  }

  const remote = remoteTools.has(tool);
  const result = remote ? remoteResult : output;
  const invalidLocalUrl =
    !remote && !["encode", "agent"].includes(tool) && value.trim() && !parsed;
  const invalidRemoteUrl = remote && value.trim() && !parsed;

  return (
    <section className="panel form-stack">
      <div className="filter-line">
        <label>
          Tool
          <select
            value={tool}
            onChange={(event: ChangeEvent<HTMLSelectElement>) => {
              setTool(event.target.value as Tool);
              setRemoteError("");
              setRemoteResult("");
            }}
          >
            <optgroup label="Browser-local tools">
              <option value="parse">URL parameter parser</option>
              <option value="clean">URL cleaner</option>
              <option value="encode">URL component encoder</option>
              <option value="utm">UTM builder</option>
              <option value="agent">User-Agent parser</option>
            </optgroup>
            <optgroup label="Remote URL inspection (server-side)">
              <option value="expand">URL expander</option>
              <option value="redirects">Redirect checker</option>
              <option value="broken">Broken-link checker</option>
              <option value="safety">URL safety checker</option>
              <option value="open-graph">Open Graph preview</option>
              <option value="ssl">SSL certificate checker</option>
            </optgroup>
          </select>
        </label>
      </div>
      <label>
        {tool === "agent" ? "User-Agent string" : "URL or text"}
        <textarea
          rows={4}
          value={value}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>) => {
            setValue(event.target.value);
            if (remote) {
              setRemoteError("");
              setRemoteResult("");
            }
          }}
          placeholder={
            tool === "agent"
              ? "Paste a User-Agent string"
              : "https://example.com/path?utm_source=newsletter"
          }
        />
      </label>
      {tool === "utm" && (
        <div className="filter-grid">
          {[
            ["Source", source, setSource],
            ["Medium", medium, setMedium],
            ["Campaign", campaign, setCampaign],
            ["Content", content, setContent],
            ["Term", term, setTerm],
          ].map(([label, val, setter]) => (
            <label key={label as string}>
              {label as string}
              <input
                value={val as string}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  (setter as (value: string) => void)(event.target.value)
                }
              />
            </label>
          ))}
        </div>
      )}
      {(invalidLocalUrl || invalidRemoteUrl) && (
        <p className="error" role="alert">
          Enter a valid HTTP or HTTPS URL.
        </p>
      )}
      {remote && (
        <div className="small muted">
          Remote inspection makes a bounded request to the submitted public host.
          Private networks, localhost, metadata endpoints, non-standard ports, unsafe
          DNS answers and unsafe redirect targets are blocked. No page scripts are
          executed and no third-party reputation provider is called.
        </div>
      )}
      {remoteError && (
        <p className="error" role="alert">
          {remoteError}
        </p>
      )}
      <label>
        Result
        <textarea
          rows={8}
          readOnly
          value={result}
          placeholder={remote ? "Run the selected remote check to see results." : ""}
        />
      </label>
      <div className="actions">
        {remote ? (
          <button
            className="button"
            type="button"
            disabled={!parsed || remoteBusy}
            onClick={() => void runRemote()}
          >
            {remoteBusy ? "Checking…" : "Run remote check"}
          </button>
        ) : (
          <button
            className="button secondary"
            type="button"
            disabled={!output}
            onClick={() => void navigator.clipboard.writeText(output)}
          >
            Copy result
          </button>
        )}
        {remote && (
          <button
            className="button secondary"
            type="button"
            disabled={!remoteResult}
            onClick={() => void navigator.clipboard.writeText(remoteResult)}
          >
            Copy report
          </button>
        )}
      </div>
      <p className="small muted">
        Public tools do not initiate device-intelligence collection. URL safety results
        are Safe/Unknown/Suspicious/Blocked only when supported by local policy; without
        a configured reputation provider, absence from the blocklist is Unknown, not
        Safe.
      </p>
    </section>
  );
}
