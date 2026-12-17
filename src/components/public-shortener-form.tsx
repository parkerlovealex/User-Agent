"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Check, LoaderCircle, X } from "lucide-react";
import { CopyValue } from "./actions";
import { isValidCustomAlias } from "@/lib/shortener-shared";
import { inspectUniversalDestination } from "@/lib/universal-links";
import type { GeneratedLinkDraft } from "./link-generator";
import { PublicShortenerQr } from "./public-shortener-qr";

type Availability =
  "empty" | "invalid" | "checking" | "available" | "unavailable" | "error";

type DetectedContentType = { id: string; label: string; templateId: string | null };
type DetectionPreview = {
  recognized: boolean;
  appId: string | null;
  appName: string;
  contentTypeId: string;
  contentType: string;
  contentId: string | null;
  templateId: string | null;
  canonicalUrl: string;
  supportedContentTypes: DetectedContentType[];
  expansionNotice: string | null;
};
type CreatedLink = {
  slug: string;
  shortUrl: string;
  destinationType: string;
  hasAppRoute: boolean;
  appName?: string;
  contentType?: string;
  canonicalUrl?: string;
  expansionNotice?: string | null;
};

const availabilityText: Record<Availability, string> = {
  empty: "",
  invalid: "Invalid short code.",
  checking: "Checking availability…",
  available: "Available",
  unavailable: "Not available",
  error: "Could not check availability. Try again.",
};

export function PublicShortenerForm({ draft }: { draft?: GeneratedLinkDraft | null }) {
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
  const [detection, setDetection] = useState<DetectionPreview | null>(null);
  const [detectionBusy, setDetectionBusy] = useState(false);
  const [detectionError, setDetectionError] = useState("");
  const [selectedContentTypeId, setSelectedContentTypeId] = useState("unknown");
  const lastDetectionInput = useRef("");
  const selectedContentType = detection?.supportedContentTypes.find(
    (item) => item.id === selectedContentTypeId,
  );
  const selectedTemplateId =
    selectedContentTypeId === "website"
      ? "website"
      : (selectedContentType?.templateId ??
        (selectedContentTypeId === "unknown" ? "" : templateId));
  const destinationInspection = inspectUniversalDestination(
    destination,
    selectedTemplateId || undefined,
  );
  const previewAppName =
    selectedContentTypeId === "website" ? "Website" : (detection?.appName ?? "Website");
  const previewContentType =
    selectedContentTypeId === "website"
      ? "Web page"
      : selectedContentTypeId === "unknown"
        ? "Unclassified app link"
        : (selectedContentType?.label ?? detection?.contentType ?? "Web page");

  useEffect(() => {
    const value = destination.trim();
    if (!value) return;
    if (lastDetectionInput.current === value) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setDetectionBusy(true);
      setDetectionError("");
      try {
        const response = await fetch("/api/link-detect", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: value }),
        });
        const result = (await response.json().catch(() => null)) as
          (DetectionPreview & { error?: string }) | null;
        if (!response.ok || !result?.canonicalUrl)
          throw new Error(result?.error ?? "This link could not be safely recognized.");
        if (controller.signal.aborted) return;
        setDetection(result);
        setSelectedContentTypeId(
          result.recognized ? (result.contentTypeId ?? "unknown") : "website",
        );
        setTemplateId(result.templateId ?? "");
        lastDetectionInput.current = result.canonicalUrl;
        if (result.canonicalUrl !== value) setDestination(result.canonicalUrl);
      } catch (error) {
        if (controller.signal.aborted) return;
        setDetection(null);
        setSelectedContentTypeId("website");
        setTemplateId("website");
        setFallbackUrl("");
        setDetectionError(
          error instanceof Error
            ? error.message
            : "This link could not be safely recognized.",
        );
      } finally {
        if (!controller.signal.aborted) setDetectionBusy(false);
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [destination]);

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
          destination_url: detection?.canonicalUrl ?? destination.trim(),
          ...(submittedAlias ? { alias: submittedAlias } : {}),
          ...(fallbackUrl.trim() ? { fallback_url: fallbackUrl.trim() } : {}),
          ...(selectedTemplateId ? { template_id: selectedTemplateId } : {}),
          ...(detection?.recognized && selectedContentTypeId !== "website"
            ? { app_link_content_type: selectedContentTypeId }
            : {}),
          ...(targetPlatform ? { target_platform: targetPlatform } : {}),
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
      setCreated({
        slug: result.slug,
        shortUrl: result.shortUrl,
        destinationType: result.destinationType ?? "web",
        hasAppRoute: result.hasAppRoute === true,
        appName: result.appName,
        contentType: result.contentType,
        canonicalUrl: result.canonicalUrl,
        expansionNotice: result.expansionNotice,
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
    setDetection(null);
    setDetectionBusy(false);
    setDetectionError("");
    setSelectedContentTypeId("unknown");
    lastDetectionInput.current = "";
  }

  if (created) {
    return (
      <section className="shortener-result" aria-live="polite">
        <div className="shortener-result-heading">
          <Check size={20} aria-hidden />
          <h3>Your short URL is ready</h3>
        </div>
        <code className="short-url-result">{created.shortUrl}</code>
        <div className="app-link-detection-preview">
          <div>
            <span>Detected app</span>
            <strong>{created.appName ?? "Website"}</strong>
          </div>
          <div>
            <span>Content type</span>
            <strong>{created.contentType ?? "Web page"}</strong>
          </div>
          {created.canonicalUrl ? (
            <div>
              <span>Canonical HTTPS link</span>
              <code>{created.canonicalUrl}</code>
            </div>
          ) : null}
        </div>
        {created.hasAppRoute ? (
          <p className="small muted">
            The destination opens automatically after three seconds. Visitors can also
            open it manually or cancel.
          </p>
        ) : null}
        {created.expansionNotice ? (
          <p className="small muted" role="status">
            {created.expansionNotice}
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
        placeholder="Paste any app or website link"
        maxLength={4096}
        required
        value={destination}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          const value = event.target.value;
          const scheme = /^([a-z][a-z0-9+.-]*):/i
            .exec(value.trim())?.[1]
            ?.toLowerCase();
          if (scheme && scheme !== "http" && scheme !== "https") {
            setDestination("");
            setDetection(null);
            setDetectionBusy(false);
            setDetectionError(
              "Only HTTP or HTTPS links are accepted. Paste a public app or content link; internal app routes are not accepted in this field.",
            );
            setSelectedContentTypeId("unknown");
            lastDetectionInput.current = "";
            return;
          }
          setDestination(value);
          setTemplateId("");
          setTargetPlatform("");
          setDetection(null);
          setDetectionBusy(false);
          setDetectionError("");
          setSelectedContentTypeId("unknown");
          lastDetectionInput.current = "";
          const nextInspection = inspectUniversalDestination(value);
          setFallbackUrl(
            nextInspection?.hasAppRoute
              ? (nextInspection.embeddedFallbackUrl ?? "")
              : "",
          );
        }}
      />
      {detectionBusy ? (
        <p className="small muted" role="status">
          Detecting app and content…
        </p>
      ) : null}
      {detectionError ? (
        <p className="small muted" role="status">
          {detectionError}
        </p>
      ) : null}
      {detection ? (
        <div className="app-link-detection-preview" aria-live="polite">
          <div>
            <span>Detected app</span>
            <strong>{previewAppName}</strong>
          </div>
          <div>
            <span>Detected content</span>
            <strong>{previewContentType}</strong>
          </div>
          <label htmlFor="shortener-content-type">
            Confirm or change content type
            <select
              id="shortener-content-type"
              value={selectedContentTypeId}
              onChange={(event) => {
                const next = event.target.value;
                const option = detection.supportedContentTypes.find(
                  (item) => item.id === next,
                );
                const nextTemplate =
                  next === "website" ? "website" : (option?.templateId ?? "");
                setSelectedContentTypeId(next);
                setTemplateId(nextTemplate);
                if (next === "website") setTargetPlatform("");
                const nextInspection = inspectUniversalDestination(
                  detection.canonicalUrl,
                  nextTemplate || undefined,
                );
                setFallbackUrl(
                  nextTemplate === "whatsapp-share-link"
                    ? (nextInspection?.embeddedFallbackUrl ?? "")
                    : "",
                );
              }}
            >
              <option value="unknown">Unclassified — use the HTTPS app link</option>
              <option value="website">Website only — no app route</option>
              {detection.supportedContentTypes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <div className="detection-canonical">
            <span>Canonical HTTPS link</span>
            <code>{detection.canonicalUrl}</code>
          </div>
          {detection.expansionNotice ? (
            <p className="small muted" role="status">
              {detection.expansionNotice}
            </p>
          ) : null}
          {!detection.recognized ? (
            <p className="small muted">
              No supported app was recognized. This will remain a plain canonical HTTPS
              smartlink.
            </p>
          ) : null}
        </div>
      ) : null}
      {destinationInspection?.hasAppRoute && !detection ? (
        <p className="small muted">
          This is an existing supported app route. Visitors must choose to open it;
          nothing launches automatically.
        </p>
      ) : null}
      {destinationInspection?.hasAppRoute ? (
        <p className="small muted">
          Short links are shareable. Do not include passwords, OTPs, private messages or
          sensitive location details.
        </p>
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
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          updateAlias(event.target.value)
        }
        aria-describedby={
          availability !== "empty" ? "shortener-alias-status" : undefined
        }
        aria-invalid={availability === "invalid" || availability === "unavailable"}
      />
      {error && (
        <p className="error" role="alert" aria-label="URL shortener error">
          {error}
        </p>
      )}
      <button
        className="button shortener-submit"
        type="submit"
        disabled={busy || detectionBusy}
      >
        {busy ? "Creating short URL…" : "Shorten URL"}
      </button>
    </form>
  );
}
