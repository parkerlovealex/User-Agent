"use client";

import { ownerSafeDestination } from "@/lib/app-link-detection.mjs";

import Image from "next/image";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { encodeQr, qrSvg } from "@/lib/qr";

type DomainItem = {
  id: number;
  domain: string;
  reason?: string;
  note?: string;
  created_at: Date | string;
};
type LinkItem = { id: string; name: string; slug: string };
type QuarantineItem = {
  id: number;
  reason: string;
  status: string;
  created_at: Date | string;
  name: string;
  slug: string;
  destination_url: string;
  detection_source: string;
  confidence: number | null;
};
type SessionItem = {
  id: string;
  createdAt: string;
  expiresAt: string;
  lastActivityAt: string;
  userAgent: string | null;
  isCurrent: boolean;
};
type DeletionItem = {
  id: string;
  contact_email: string | null;
  status: string;
  request_note: string;
  created_at: Date | string;
  has_browser_cookie: boolean;
};

async function api(path: string, method: string, body?: unknown) {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const result: unknown =
    response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof result === "object" && result !== null && "error" in result
        ? String(result.error)
        : "Request failed.";
    throw new Error(message);
  }
  return result as Record<string, unknown>;
}

function date(value: Date | string) {
  return new Date(value).toLocaleString();
}

export function SecurityCenter({
  blockedDomains,
  allowedDomains,
  links,
  quarantine,
  sessions: initialSessions,
  mfaEnabled: initialMfaEnabled,
  deletionRequests,
}: {
  blockedDomains: DomainItem[];
  allowedDomains: DomainItem[];
  links: LinkItem[];
  quarantine: QuarantineItem[];
  sessions: SessionItem[];
  mfaEnabled: boolean;
  deletionRequests: DeletionItem[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState<"blocked" | "allowed">("blocked");
  const [domain, setDomain] = useState("");
  const [note, setNote] = useState("");
  const [domainSearch, setDomainSearch] = useState("");
  const [selectedLink, setSelectedLink] = useState(links[0]?.id ?? "");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [checkResult, setCheckResult] = useState("");
  const [mfaEnabled, setMfaEnabled] = useState(initialMfaEnabled);
  const [setupSecret, setSetupSecret] = useState("");
  const [setupUri, setSetupUri] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [sessions, setSessions] = useState(initialSessions);
  const [deletionRecordIds, setDeletionRecordIds] = useState<Record<string, string>>(
    {},
  );

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The operation failed.");
    } finally {
      setBusy("");
    }
  }

  async function addDomain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run("domain", async () => {
      await api("/api/admin/security/domains", "POST", { kind, domain, note });
      setDomain("");
      setNote("");
      setMessage(`${kind === "blocked" ? "Blocked" : "Allowed"} domain saved.`);
      router.refresh();
    });
  }

  async function removeDomain(itemKind: "blocked" | "allowed", id: number) {
    await run(`domain-${id}`, async () => {
      await api("/api/admin/security/domains", "DELETE", { kind: itemKind, id });
      setMessage("Domain policy entry removed.");
      router.refresh();
    });
  }

  async function checkLink() {
    await run("check", async () => {
      const result = await api("/api/admin/security/checks", "POST", {
        linkId: selectedLink,
      });
      setCheckResult(JSON.stringify(result, null, 2));
      setMessage("Local destination policy check completed.");
      router.refresh();
    });
  }

  async function reviewQuarantine(
    id: number,
    action: "restore" | "disable" | "delete",
  ) {
    await run(`quarantine-${id}`, async () => {
      await api(`/api/admin/security/quarantine/${id}`, "PATCH", { action });
      setMessage(`Quarantine item ${action}d.`);
      router.refresh();
    });
  }

  async function startMfa() {
    await run("mfa-setup", async () => {
      const result = await api("/api/admin/security/mfa", "POST", { action: "setup" });
      const uri = String(result.uri);
      setSetupUri(uri);
      setSetupSecret(String(result.secret));
      setMessage(
        "Scan the QR code or enter the secret in your authenticator, then verify a current code.",
      );
    });
  }

  async function enableMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run("mfa-enable", async () => {
      const result = await api("/api/admin/security/mfa", "POST", {
        action: "enable",
        code: mfaCode,
      });
      setRecoveryCodes(
        Array.isArray(result.recoveryCodes) ? result.recoveryCodes.map(String) : [],
      );
      setMfaEnabled(true);
      setSetupSecret("");
      setSetupUri("");
      setMfaCode("");
      const sessionResult = await api("/api/admin/sessions", "GET");
      if (Array.isArray(sessionResult.sessions))
        setSessions(sessionResult.sessions as SessionItem[]);
      setMessage(
        "Two-factor authentication enabled. Save the recovery codes now; they will not be shown again.",
      );
      router.refresh();
    });
  }

  async function disableMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run("mfa-disable", async () => {
      await api("/api/admin/security/mfa", "POST", {
        action: "disable",
        code: mfaCode,
      });
      setMfaEnabled(false);
      setMfaCode("");
      setRecoveryCodes([]);
      setMessage("Two-factor authentication disabled.");
      router.refresh();
    });
  }

  async function revokeSession(id: string) {
    await run(`session-${id}`, async () => {
      await api("/api/admin/sessions", "POST", { action: "revoke", sessionId: id });
      setSessions((current) => current.filter((session) => session.id !== id));
      setMessage("Session revoked.");
    });
  }

  async function revokeAll() {
    await run("sessions-all", async () => {
      await api("/api/admin/sessions", "POST", { action: "revoke_all" });
      window.location.assign("/admin/login");
    });
  }

  async function processDeletion(id: string, action: "verify" | "complete" | "reject") {
    await run(`deletion-${id}`, async () => {
      const recordIds = (deletionRecordIds[id] ?? "")
        .split(/[\\s,]+/)
        .map((item) => item.trim())
        .filter(Boolean);
      await api(`/api/admin/security/deletion-requests/${id}`, "PATCH", {
        action,
        recordIds,
      });
      setMessage(`Deletion request ${action}d.`);
      router.refresh();
    });
  }

  const qr = setupUri
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg(encodeQr(setupUri, "L")))}`
    : "";
  const visibleBlocked = blockedDomains.filter((item) =>
    item.domain.includes(domainSearch.trim().toLowerCase()),
  );
  const visibleAllowed = allowedDomains.filter((item) =>
    item.domain.includes(domainSearch.trim().toLowerCase()),
  );

  return (
    <div className="form-stack">
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="success-text" role="status">
          {message}
        </p>
      )}

      <section className="panel form-stack">
        <h2>Domain policy</h2>
        <form className="form-stack" onSubmit={addDomain}>
          <label>
            Policy
            <select
              value={kind}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                setKind(event.target.value as "blocked" | "allowed")
              }
            >
              <option value="blocked">Blocked domain</option>
              <option value="allowed">Allowed domain</option>
            </select>
          </label>
          <label>
            Domain
            <input
              required
              maxLength={253}
              value={domain}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                setDomain(event.target.value)
              }
              placeholder="example.com"
            />
          </label>
          <label>
            Reason / note
            <input
              maxLength={500}
              value={note}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                setNote(event.target.value)
              }
              placeholder="Why is this domain in the policy?"
            />
          </label>
          <button className="button" disabled={busy === "domain"}>
            {busy === "domain" ? "Saving…" : "Save domain rule"}
          </button>
        </form>
        <label>
          Search domain rules
          <input
            value={domainSearch}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              setDomainSearch(event.target.value)
            }
            placeholder="Search exact domain names"
          />
        </label>
        <div className="grid-two">
          <div>
            <h3>Blocked domains</h3>
            {visibleBlocked.length ? (
              visibleBlocked.map((item) => (
                <div className="actions" key={item.id}>
                  <span>
                    <strong>{item.domain}</strong>
                    <small className="muted">
                      {" "}
                      {item.reason} · {date(item.created_at)}
                    </small>
                  </span>
                  <button
                    className="button danger compact"
                    type="button"
                    disabled={busy === `domain-${item.id}`}
                    onClick={() => void removeDomain("blocked", item.id)}
                  >
                    Remove
                  </button>
                </div>
              ))
            ) : (
              <p className="muted small">No blocked domains.</p>
            )}
          </div>
          <div>
            <h3>Allowed domains</h3>
            {visibleAllowed.length ? (
              visibleAllowed.map((item) => (
                <div className="actions" key={item.id}>
                  <span>
                    <strong>{item.domain}</strong>
                    <small className="muted">
                      {" "}
                      {item.note} · {date(item.created_at)}
                    </small>
                  </span>
                  <button
                    className="button secondary compact"
                    type="button"
                    disabled={busy === `domain-${item.id}`}
                    onClick={() => void removeDomain("allowed", item.id)}
                  >
                    Remove
                  </button>
                </div>
              ))
            ) : (
              <p className="muted small">No allowed domains.</p>
            )}
          </div>
        </div>
        <p className="small muted">
          Matching is exact host or subdomain only; substring lookalikes do not match.
          Allowlisting never guarantees safety.
        </p>
      </section>

      <section className="panel form-stack">
        <h2>Destination safety check</h2>
        <label>
          Smartlink
          <select
            value={selectedLink}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              setSelectedLink(event.target.value)
            }
          >
            {links.map((link) => (
              <option key={link.id} value={link.id}>
                {link.name} · {link.slug}
              </option>
            ))}
          </select>
        </label>
        <div className="actions">
          <button
            className="button"
            type="button"
            disabled={!selectedLink || busy === "check"}
            onClick={() => void checkLink()}
          >
            {busy === "check" ? "Checking…" : "Run local policy check"}
          </button>
        </div>
        {checkResult && <pre className="code-panel">{checkResult}</pre>}
        <p className="small muted">
          Checks use administrator domain policy only. No reputation provider is
          configured; non-blocked results remain Unknown. Blocked-domain matches are
          quarantined for review. Suspicious or unknown results are not automatically
          disabled.
        </p>
      </section>

      <section className="panel form-stack">
        <h2>Quarantine review</h2>
        {quarantine.length === 0 ? (
          <p className="muted">No pending quarantine items.</p>
        ) : (
          quarantine.map((item) => (
            <article className="panel" key={item.id}>
              <div className="actions">
                <strong>
                  {item.name} · {item.slug}
                </strong>
                <span className="pill">{item.status}</span>
              </div>
              <p className="small">{ownerSafeDestination(item.destination_url)}</p>
              <p>{item.reason}</p>
              <p className="small muted">
                Source: {item.detection_source} · Confidence:{" "}
                {item.confidence ?? "Not supplied"} · {date(item.created_at)}
              </p>
              <div className="actions">
                <button
                  className="button secondary compact"
                  type="button"
                  disabled={busy === `quarantine-${item.id}`}
                  onClick={() => void reviewQuarantine(item.id, "restore")}
                >
                  Restore
                </button>
                <button
                  className="button secondary compact"
                  type="button"
                  disabled={busy === `quarantine-${item.id}`}
                  onClick={() => void reviewQuarantine(item.id, "disable")}
                >
                  Disable
                </button>
                <button
                  className="button danger compact"
                  type="button"
                  disabled={busy === `quarantine-${item.id}`}
                  onClick={() => void reviewQuarantine(item.id, "delete")}
                >
                  Move to recycle bin
                </button>
              </div>
            </article>
          ))
        )}
      </section>

      <section className="panel form-stack">
        <h2>Administrator two-factor authentication</h2>
        <p className="small muted">
          TOTP uses a 30-second time step with a ±1-step verification window. Recovery
          codes are hashed at rest and each code works once.
        </p>
        {mfaEnabled ? (
          <>
            <p>
              <strong>Enabled</strong>
            </p>
            <form className="form-stack" onSubmit={disableMfa}>
              <label>
                Current authenticator or unused recovery code
                <input
                  value={mfaCode}
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    setMfaCode(event.target.value)
                  }
                  required
                  maxLength={32}
                  autoComplete="one-time-code"
                />
              </label>
              <button className="button danger" disabled={busy === "mfa-disable"}>
                {busy === "mfa-disable"
                  ? "Disabling…"
                  : "Disable two-factor authentication"}
              </button>
            </form>
          </>
        ) : (
          <>
            <p>
              <strong>Not enabled</strong>
            </p>
            {!setupUri ? (
              <button
                className="button"
                type="button"
                disabled={busy === "mfa-setup"}
                onClick={() => void startMfa()}
              >
                {busy === "mfa-setup" ? "Preparing…" : "Set up authenticator"}
              </button>
            ) : (
              <>
                <div className="actions">
                  <Image
                    src={qr}
                    alt="Authenticator setup QR code"
                    width={180}
                    height={180}
                    unoptimized
                  />
                  <div>
                    <p>Manual setup key</p>
                    <code>{setupSecret}</code>
                    <p className="small muted">Account label: CPA Smartlink owner</p>
                  </div>
                </div>
                <form className="form-stack" onSubmit={enableMfa}>
                  <label>
                    6-digit authenticator code
                    <input
                      value={mfaCode}
                      onChange={(event: ChangeEvent<HTMLInputElement>) =>
                        setMfaCode(event.target.value)
                      }
                      required
                      minLength={6}
                      maxLength={6}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    />
                  </label>
                  <button className="button" disabled={busy === "mfa-enable"}>
                    {busy === "mfa-enable" ? "Verifying…" : "Verify and enable"}
                  </button>
                </form>
              </>
            )}
          </>
        )}
        {recoveryCodes.length > 0 && (
          <div className="panel form-stack">
            <h3>Save your recovery codes now</h3>
            <p className="small muted">
              These codes are shown once. Store them securely and do not share them.
            </p>
            <pre className="code-panel">{recoveryCodes.join("\n")}</pre>
            <button
              className="button secondary"
              type="button"
              onClick={() =>
                void navigator.clipboard.writeText(recoveryCodes.join("\n"))
              }
            >
              Copy recovery codes
            </button>
          </div>
        )}
      </section>

      <section className="panel form-stack">
        <h2>Administrator sessions</h2>
        {sessions.length === 0 ? (
          <p className="muted">No other active sessions are listed.</p>
        ) : (
          sessions.map((session) => (
            <div className="panel" key={session.id}>
              <div className="actions">
                <strong>
                  {session.isCurrent ? "Current session" : "Other session"}
                </strong>
                {!session.isCurrent && (
                  <button
                    className="button danger compact"
                    type="button"
                    disabled={busy === `session-${session.id}`}
                    onClick={() => void revokeSession(session.id)}
                  >
                    Revoke
                  </button>
                )}
              </div>
              <p className="small muted">
                Created: {date(session.createdAt)} · Last activity:{" "}
                {date(session.lastActivityAt)} · Expires: {date(session.expiresAt)}
              </p>
              <p className="small">{session.userAgent || "User-Agent unavailable"}</p>
            </div>
          ))
        )}
        <button
          className="button danger"
          type="button"
          disabled={busy === "sessions-all"}
          onClick={() => void revokeAll()}
        >
          Sign out all sessions (including this one)
        </button>
      </section>

      <section className="panel form-stack">
        <h2>Data deletion requests</h2>
        {deletionRequests.length === 0 ? (
          <p className="muted">No pending deletion requests.</p>
        ) : (
          deletionRequests.map((item) => (
            <article className="panel" key={item.id}>
              <div className="actions">
                <strong>{item.contact_email || "No contact email"}</strong>
                <span className="pill">{item.status}</span>
              </div>
              <p className="small muted">
                {date(item.created_at)} ·{" "}
                {item.has_browser_cookie
                  ? "Browser cookie locator available"
                  : "Manual record identification required"}
              </p>
              <p>{item.request_note}</p>
              {!item.has_browser_cookie && item.status === "verified" && (
                <label>
                  Exact visit record IDs (comma or space separated)
                  <input
                    value={deletionRecordIds[item.id] ?? ""}
                    onChange={(event: ChangeEvent<HTMLInputElement>) =>
                      setDeletionRecordIds((current) => ({
                        ...current,
                        [item.id]: event.target.value,
                      }))
                    }
                    placeholder="UUID from the admin visit records"
                  />
                </label>
              )}
              <div className="actions">
                {item.status === "pending" && (
                  <button
                    className="button secondary compact"
                    type="button"
                    disabled={busy === `deletion-${item.id}`}
                    onClick={() => void processDeletion(item.id, "verify")}
                  >
                    Mark verified
                  </button>
                )}
                {item.status === "verified" && (
                  <button
                    className="button compact"
                    type="button"
                    disabled={busy === `deletion-${item.id}`}
                    onClick={() => void processDeletion(item.id, "complete")}
                  >
                    Complete deletion
                  </button>
                )}
                {["pending", "verified"].includes(item.status) && (
                  <button
                    className="button danger compact"
                    type="button"
                    disabled={busy === `deletion-${item.id}`}
                    onClick={() => void processDeletion(item.id, "reject")}
                  >
                    Reject
                  </button>
                )}
              </div>
            </article>
          ))
        )}
        <p className="small muted">
          A current first-party cookie verifies browser possession and permits deletion
          of records linked to that cookie. Email-only requests require separate owner
          verification and manual record identification before completion.
        </p>
      </section>
    </div>
  );
}
