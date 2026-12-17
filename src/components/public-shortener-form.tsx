"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Check, LoaderCircle, X } from "lucide-react";
import { CopyValue } from "./actions";
import { isValidCustomAlias } from "@/lib/shortener-shared";
import {
  appNameForDestination,
  inspectUniversalDestination,
} from "@/lib/universal-links";
import type { GeneratedLinkDraft } from "./link-generator";
import { PublicShortenerQr } from "./public-shortener-qr";

type Availability =
  | "empty"
  | "invalid"
  | "checking"
  | "available"
  | "unavailable"
  | "error";

type CreatedLink = {
  slug: string;
  shortUrl: string;
  destinationType: string;
  autoLaunchAfterNotice: boolean;
};

const availabilityText: Record<Availability, string> = {
  empty: "",
  invalid: "Invalid short code.",
  checking: "Checking availability…",
  available: "Available",
  unavailable: "Not available",
  error: "Could not check availability. Try again.",
};

export function PublicShortenerForm({
  draft,
}: {
  draft?: GeneratedLinkDraft | null;
}) {
  const destinationInput = useRef<HTMLInputElement>(null);
  const formElement = useRef<HTMLFormElement>(null);
  const requestSequence = useRef(0);
  const [destination, setDestination] = useState(() => draft?.destination ?? "");
  const [fallbackUrl, setFallbackUrl] = useState(() => draft?.fallbackUrl ?? "");
  const [templateId, setTemplateId] = useState(() => draft?.templateId ?? "");
  const [targetPlatform, setTargetPlatform] = useState(
    () => draft?.targetPlatform ?? "",
  );
  const [alias, setAlias] = useState("");
  const [availability, setAvailability] = useState<Availability>("empty");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedLink | null>(null);
  const destinationInspection = inspectUniversalDestination(destination);

  useEffect(() => {
    // Expose hydration readiness for reliable touch/browser automation. This is
    // a DOM marker only; it does not change rendering or introduce state churn.
    if (formElement.current) formElement.current.dataset.hydrated = "true";
    if (draft) destinationInput.current?.focus();
  }, [draft]);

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
          ...(fallbackUrl.trim() ? { fallback_url: fallbackUrl.trim() } : {}),
          ...(templateId ? { template_id: templateId } : {}),
          ...(targetPlatform ? { target_platform: targetPlatform } : {}),
        }),
      });
      const result = (await response.json().catch(() => null)) as
        | (CreatedLink & { error?: string })
        | null;
      if (!response.ok) {
        if (response.status === 409 && alias === submittedAlias)
          setAvailability("unavailable");
        throw new Error(result?.error ?? "The short URL could not be created.");
      }
      if (!result?.shortUrl || !result.slug)
        throw new Error("The server returned an incomplete short URL.");
      setCreated({
        slug: result.slug,
        shortUrl: result.shortUrl,
        destinationType: result.destinationType ?? "web",
        autoLaunchAfterNotice: result.autoLaunchAfterNotice === true,
      });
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
    setFallbackUrl("");
    setTemplateId("");
    setTargetPlatform("");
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
        {created.autoLaunchAfterNotice ? (
          <p className="small muted">
            Visitors will see the app name and destination during the three-second notice. The app will be opened automatically afterward when the browser allows it; a website fallback remains available if launch is blocked.
          </p>
        ) : null}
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
    <form
      ref={formElement}
      className="shortener-form"
      data-hydrated="false"
      onSubmit={submit}
      aria-busy={busy}
    >
      <label htmlFor="shortener-destination">Destination URL</label>
      <input
        ref={destinationInput}
        id="shortener-destination"
        aria-label="URL Shortener Destination URL"
        type="text"
        name="destination_url"
        inputMode="url"
        autoComplete="url"
        placeholder="https://example.com or a supported app URI"
        maxLength={4096}
        required
        value={destination}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          const value = event.target.value;
          const nextInspection = inspectUniversalDestination(value);
          setDestination(value);
          setTemplateId("");
          setTargetPlatform("");
          setFallbackUrl(
            nextInspection?.autoLaunchAfterNotice
              ? nextInspection.embeddedFallbackUrl ?? ""
              : "",
          );
        }}
      />
      {destination ? (
        <p className="small muted" role="status">
          {destinationInspection
            ? destinationInspection.autoLaunchAfterNotice
              ? `${appNameForDestination(destination, destinationInspection.templateId)} · ${destinationInspection.targetPlatform ?? "compatible handler"} · auto-opens after the three-second notice; fallback if blocked. ${destinationInspection.compatibilityNote}`
              : "Web destination"
            : "Unsupported or invalid destination"}
        </p>
      ) : null}
      {destinationInspection?.autoLaunchAfterNotice ? (
        <>
          <p className="small muted">
            Short links are shareable. Do not include passwords, OTPs, private messages or sensitive location details.
          </p>
          <label htmlFor="shortener-fallback">
          Website fallback (optional)
          <input
            id="shortener-fallback"
            type="url"
            inputMode="url"
            value={fallbackUrl}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              setFallbackUrl(event.target.value)
            }
            placeholder="https://example.com/fallback"
            maxLength={2048}
          />
          </label>
        </>
      ) : null}
      {availability !== "empty" ? (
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
      ) : null}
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
        aria-describedby={availability !== "empty" ? "shortener-alias-status" : undefined}
        aria-invalid={availability === "invalid" || availability === "unavailable"}
      />
      {error && (
        <p className="error" role="alert" aria-label="URL shortener error">
          {error}
        </p>
      )}
      <button className="button shortener-submit" type="submit" disabled={busy}>
        {busy ? "Creating short URL…" : "Shorten URL"}
      </button>
    </form>
  );
}
