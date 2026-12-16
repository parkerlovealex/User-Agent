"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Check, LoaderCircle, X } from "lucide-react";
import { CopyValue } from "./actions";
import { isValidCustomAlias } from "@/lib/shortener-shared";
import { PublicShortenerQr } from "./public-shortener-qr";

type Availability =
  "empty" | "invalid" | "checking" | "available" | "unavailable" | "error";
type CreatedLink = { slug: string; shortUrl: string };

const availabilityText: Record<Availability, string> = {
  empty: "",
  invalid: "Use 4–7 letters or numbers. Reserved paths cannot be used.",
  checking: "Checking availability…",
  available: "Available",
  unavailable: "Not available",
  error: "Could not check availability. Try again.",
};

export function PublicShortenerForm() {
  const [destination, setDestination] = useState("");
  const [alias, setAlias] = useState("");
  const [availability, setAvailability] = useState<Availability>("empty");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedLink | null>(null);
  const requestSequence = useRef(0);

  useEffect(() => {
    if (!alias || !isValidCustomAlias(alias)) return;

    const sequence = ++requestSequence.current;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/shortener/availability?slug=${encodeURIComponent(alias)}`,
          { cache: "no-store", credentials: "omit", signal: controller.signal },
        );
        if (!response.ok) throw new Error("Availability request failed.");
        const result = (await response.json()) as {
          available?: boolean;
          valid?: boolean;
        };
        if (controller.signal.aborted || sequence !== requestSequence.current) return;
        if (!result.valid) setAvailability("invalid");
        else setAvailability(result.available ? "available" : "unavailable");
      } catch {
        if (!controller.signal.aborted && sequence === requestSequence.current)
          setAvailability("error");
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [alias]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const submittedAlias = alias;
    try {
      const response = await fetch("/api/shortener", {
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination_url: destination.trim(),
          ...(submittedAlias ? { alias: submittedAlias } : {}),
        }),
      });
      const result = (await response.json().catch(() => null)) as
        (CreatedLink & { error?: string }) | null;
      if (!response.ok) {
        if (response.status === 409 && alias === submittedAlias)
          setAvailability("unavailable");
        throw new Error(result?.error ?? "The short URL could not be created.");
      }
      if (!result?.shortUrl || !result.slug)
        throw new Error("The server returned an incomplete short URL.");
      setCreated({ slug: result.slug, shortUrl: result.shortUrl });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "The short URL could not be created.",
      );
    } finally {
      setBusy(false);
    }
  }

  function updateAlias(value: string) {
    requestSequence.current += 1;
    setAlias(value);
    if (!value) setAvailability("empty");
    else if (!isValidCustomAlias(value)) setAvailability("invalid");
    else setAvailability("checking");
  }

  function reset() {
    requestSequence.current += 1;
    setDestination("");
    setAlias("");
    setAvailability("empty");
    setError("");
    setCreated(null);
  }

  if (created) {
    return (
      <section className="shortener-result" aria-live="polite">
        <div className="shortener-result-heading">
          <Check size={20} aria-hidden />
          <h3>Your short URL is ready</h3>
        </div>
        <code className="short-url-result">{created.shortUrl}</code>
        <div className="actions">
          <CopyValue value={created.shortUrl} label="Copy short URL" />
          <a
            className="button secondary"
            href={created.shortUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open short URL
          </a>
          <button className="button secondary" type="button" onClick={reset}>
            Shorten another URL
          </button>
        </div>
        <PublicShortenerQr shortUrl={created.shortUrl} slug={created.slug} />
      </section>
    );
  }

  return (
    <form className="shortener-form" onSubmit={submit}>
      <label htmlFor="shortener-destination">Destination URL</label>
      <input
        id="shortener-destination"
        type="url"
        name="destination_url"
        inputMode="url"
        autoComplete="url"
        placeholder="https://example.com/page"
        maxLength={2048}
        required
        value={destination}
        onChange={(event: ChangeEvent<HTMLInputElement>) => setDestination(event.target.value)}
      />
      <div
        id="shortener-alias-status"
        className={`availability availability-${availability}`}
        role="status"
        aria-live="polite"
      >
        {availability === "available" && <Check size={16} aria-hidden />}
        {availability === "unavailable" && <X size={16} aria-hidden />}
        {availability === "checking" && <LoaderCircle size={16} aria-hidden />}
        {availability === "invalid" && <X size={16} aria-hidden />}
        {availability === "error" && <X size={16} aria-hidden />}
        <span>{availabilityText[availability]}</span>
      </div>
      <label htmlFor="shortener-alias">Custom short code (optional)</label>
      <input
        id="shortener-alias"
        name="alias"
        autoComplete="off"
        spellCheck={false}
        maxLength={7}
        placeholder="4–7 letters or numbers"
        value={alias}
        onChange={(event: ChangeEvent<HTMLInputElement>) => updateAlias(event.target.value)}
        aria-describedby="shortener-alias-help shortener-alias-status"
        aria-invalid={availability === "invalid" || availability === "unavailable"}
      />
      <p id="shortener-alias-help" className="small muted">
        Use 4–7 letters or numbers. Reserved paths cannot be used. Leave blank for a
        secure four-character code. Letter case does not affect uniqueness.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button shortener-submit" type="submit" disabled={busy}>
        {busy ? "Creating short URL…" : "Shorten URL"}
      </button>
      <p className="small muted">
        A short notice appears before a public link opens.
      </p>
    </form>
  );
}
