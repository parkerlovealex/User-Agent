"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { encodeQr, qrSvg } from "@/lib/qr";
import { downloadBlob, qrPdfBlob, qrRasterBlob } from "./qr-download";

export function PublicShortenerQr({
  shortUrl,
  slug,
}: {
  shortUrl: string;
  slug: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const qrUrl = useMemo(() => {
    const url = new URL(shortUrl);
    // Public QR payloads always point to the HTTPS short-link origin.
    url.protocol = "https:";
    url.searchParams.set("qr", "1");
    return url.href;
  }, [shortUrl]);
  const generated = useMemo(() => {
    try {
      return {
        svg: qrSvg(encodeQr(qrUrl, "M"), {
          foreground: "#111827",
          background: "#ffffff",
          cornerColor: "#111827",
          quietZone: 4,
        }),
        error: "",
      };
    } catch (cause) {
      return {
        svg: "",
        error: cause instanceof Error ? cause.message : "QR generation failed.",
      };
    }
  }, [qrUrl]);
  const svg = generated.svg;

  async function download(format: "png" | "svg" | "jpg" | "pdf") {
    if (!svg) return;
    setBusy(true);
    setError("");
    try {
      const blob =
        format === "svg"
          ? new Blob([svg], { type: "image/svg+xml;charset=utf-8" })
          : format === "pdf"
            ? await qrPdfBlob(svg)
            : await qrRasterBlob(svg, format, 1024);
      downloadBlob(blob, `smartlink-${slug}-qr.${format}`);
      await fetch("/api/qr/events", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, format }),
      }).catch(() => undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "QR export failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!svg)
    return (
      <p role="alert" className="error">
        {generated.error || error}
      </p>
    );
  return (
    <section className="shortener-qr-result" aria-label="Dynamic QR code">
      <h4>Dynamic QR code</h4>
      <p className="small muted">
        This code points to your short URL with QR attribution, so it remains valid if
        the destination changes.
      </p>
      <Image
        className="qr-preview-image qr-public-preview"
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
        alt={`QR code for ${qrUrl}`}
        width={320}
        height={320}
        unoptimized
      />
      <div className="actions">
        <button
          className="button secondary"
          type="button"
          disabled={busy}
          onClick={() => void download("png")}
        >
          PNG
        </button>
        <button
          className="button secondary"
          type="button"
          disabled={busy}
          onClick={() => void download("svg")}
        >
          SVG
        </button>
        <button
          className="button secondary"
          type="button"
          disabled={busy}
          onClick={() => void download("jpg")}
        >
          JPG
        </button>
        <button
          className="button secondary"
          type="button"
          disabled={busy}
          onClick={() => void download("pdf")}
        >
          PDF
        </button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
