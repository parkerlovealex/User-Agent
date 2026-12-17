"use client";

import Image from "next/image";
import { useMemo, useState, type ChangeEvent } from "react";
import { encodeQr, qrSvg } from "@/lib/qr";
import {
  DEFAULT_QR_DESIGN,
  parseQrDesign,
  qrTemplate,
  type QrDesign,
  type QrTemplate,
} from "@/lib/qr-design";
import { downloadBlob, qrPdfBlob, qrRasterBlob, zipStore } from "./qr-download";

type QrLink = {
  id: string;
  name: string;
  slug: string;
  shortUrl: string;
  design?: unknown;
};

const templates: Array<{ value: QrTemplate; label: string }> = [
  { value: "classic", label: "Classic" },
  { value: "minimal", label: "Minimal" },
  { value: "business", label: "Business" },
  { value: "modern", label: "Modern" },
  { value: "rounded", label: "Rounded" },
  { value: "brand", label: "Brand style" },
  { value: "high-contrast", label: "High contrast" },
  { value: "print-optimized", label: "Print optimized" },
];

function validDesign(value: unknown): QrDesign {
  return parseQrDesign(value) ?? DEFAULT_QR_DESIGN;
}
function toLocalDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function QrStudio({ links }: { links: QrLink[] }) {
  const [selectedId, setSelectedId] = useState(links[0]?.id ?? "");
  const [design, setDesign] = useState<QrDesign>(
    links[0] ? validDesign(links[0].design) : DEFAULT_QR_DESIGN,
  );
  const [logoDataUrl, setLogoDataUrl] = useState("");
  const [resolution, setResolution] = useState(1024);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selected = links.find((link) => link.id === selectedId) ?? null;

  function selectLink(id: string) {
    const next = links.find((link) => link.id === id) ?? null;
    setSelectedId(id);
    setDesign(validDesign(next?.design));
    setLogoDataUrl("");
    setError("");
    setMessage("");
  }

  const generated = useMemo(() => {
    if (!selected)
      return { svg: "", error: "Choose a Smartlink to generate a QR code." };
    try {
      const matrix = encodeQr(selected.shortUrl, design.level);
      return {
        svg: qrSvg(matrix, {
          foreground: design.foreground,
          background: design.background,
          cornerColor: design.cornerColor,
          dot: design.dot,
          cornerPattern: design.cornerPattern,
          quietZone: design.quietZone,
          logoDataUrl: logoDataUrl || undefined,
          logoScale: logoDataUrl ? design.logoScale : 0,
        }),
        error: "",
      };
    } catch (cause) {
      return {
        svg: "",
        error: cause instanceof Error ? cause.message : "QR generation failed.",
      };
    }
  }, [selected, design, logoDataUrl]);

  function update<K extends keyof QrDesign>(key: K, value: QrDesign[K]) {
    setDesign((current) => ({ ...current, [key]: value }));
    setMessage("");
  }

  async function recordDownload(
    linkId: string,
    format: "png" | "svg" | "jpg" | "pdf" | "zip",
  ) {
    try {
      await fetch("/api/admin/qr/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ linkId, format }),
        cache: "no-store",
      });
    } catch {
      // The file download must remain available if aggregate event logging fails.
    }
  }

  async function download(format: "png" | "svg" | "jpg" | "pdf") {
    if (!selected || !generated.svg) return;
    setBusy(true);
    setError("");
    try {
      let blob: Blob;
      if (format === "svg")
        blob = new Blob([generated.svg], { type: "image/svg+xml;charset=utf-8" });
      else if (format === "pdf") blob = await qrPdfBlob(generated.svg);
      else blob = await qrRasterBlob(generated.svg, format, resolution);
      downloadBlob(blob, `smartlink-${selected.slug}-qr.${format}`);
      await recordDownload(selected.id, format);
      setMessage(`${format.toUpperCase()} export prepared.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "QR export failed.");
    } finally {
      setBusy(false);
    }
  }

  async function saveDesign() {
    if (!selected || !generated.svg) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/qr/design", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ linkId: selected.id, design }),
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not save QR design.");
      setMessage("QR design saved. The code still points to the short URL.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save QR design.");
    } finally {
      setBusy(false);
    }
  }

  async function bulkZip() {
    const chosen = links.filter((link) => selectedIds.includes(link.id));
    if (!chosen.length) {
      setError("Select at least one Smartlink for bulk QR export.");
      return;
    }
    if (chosen.length > 50) {
      setError("Bulk QR ZIP is limited to 50 links per archive.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const files = chosen.map((link) => {
        const svg = qrSvg(encodeQr(link.shortUrl, design.level), {
          foreground: design.foreground,
          background: design.background,
          cornerColor: design.cornerColor,
          dot: design.dot,
          cornerPattern: design.cornerPattern,
          quietZone: design.quietZone,
        });
        return {
          name: `${link.slug}-qr.svg`,
          blob: new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
        };
      });
      const archive = await zipStore(files);
      downloadBlob(archive, "smartlink-qr-bulk.zip");
      await Promise.all(chosen.map((link) => recordDownload(link.id, "zip")));
      setMessage(`${chosen.length} QR codes exported in one ZIP.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Bulk QR export failed.");
    } finally {
      setBusy(false);
    }
  }

  function readLogo(file: File | undefined) {
    if (!file) return;
    if (!/image\/(png|jpeg|webp)/i.test(file.type) || file.size > 100 * 1024) {
      setError("Choose a PNG, JPEG or WebP logo smaller than 100 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      setLogoDataUrl(reader.result);
      setDesign((current) => ({
        ...current,
        level: "H",
        logoScale: current.logoScale || 0.1,
      }));
      setError("");
    };
    reader.onerror = () => setError("The selected logo could not be read.");
    reader.readAsDataURL(file);
  }

  if (!links.length)
    return (
      <p className="muted">No active Smartlinks are available for QR generation.</p>
    );

  return (
    <div className="form-stack">
      <label>
        Smartlink
        <select
          value={selectedId}
          onChange={(event: ChangeEvent<HTMLSelectElement>) =>
            selectLink(event.target.value)
          }
        >
          {links.map((link) => (
            <option key={link.id} value={link.id}>
              {link.name} · {link.slug}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <p className="small muted">
          QR content: <code>{selected.shortUrl}</code>. Destination changes do not
          invalidate this dynamic QR.
        </p>
      )}

      <div className="qr-studio-layout">
        <section className="panel form-stack">
          <h3>QR design</h3>
          <label>
            Template
            <select
              value={design.template}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                setDesign({
                  ...qrTemplate(event.target.value as QrTemplate),
                  expiresAt: design.expiresAt,
                })
              }
            >
              {templates.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <div className="qr-color-grid">
            <label>
              Foreground
              <input
                type="color"
                value={design.foreground}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  update("foreground", event.target.value)
                }
              />
            </label>
            <label>
              Background
              <input
                type="color"
                value={design.background}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  update("background", event.target.value)
                }
              />
            </label>
            <label>
              Corner color
              <input
                type="color"
                value={design.cornerColor}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  update("cornerColor", event.target.value)
                }
              />
            </label>
          </div>
          <label>
            Dot pattern
            <select
              value={design.dot}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                update("dot", event.target.value as QrDesign["dot"])
              }
            >
              <option value="square">Square</option>
              <option value="rounded">Rounded</option>
              <option value="dots">Dots</option>
            </select>
          </label>
          <label>
            Corner pattern
            <select
              value={design.cornerPattern}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                update("cornerPattern", event.target.value as QrDesign["cornerPattern"])
              }
            >
              <option value="square">Square</option>
              <option value="rounded">Rounded</option>
              <option value="dots">Dots</option>
            </select>
          </label>
          <label>
            Error correction
            <select
              value={design.level}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                update("level", event.target.value as QrDesign["level"])
              }
            >
              <option value="L">Low</option>
              <option value="M">Medium</option>
              <option value="Q">Quartile</option>
              <option value="H">High</option>
            </select>
          </label>
          <label>
            Quiet zone: {design.quietZone} modules
            <input
              type="range"
              min="2"
              max="8"
              step="1"
              value={design.quietZone}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                update("quietZone", Number(event.target.value))
              }
            />
          </label>
          <label>
            Logo image (optional, local only)
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                readLogo(event.target.files?.[0])
              }
            />
          </label>
          {logoDataUrl && (
            <label>
              Logo size: {Math.round(design.logoScale * 100)}%
              <input
                type="range"
                min="0.04"
                max="0.12"
                step="0.01"
                value={design.logoScale}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  update("logoScale", Number(event.target.value))
                }
              />
            </label>
          )}
          <p className="small muted">
            Logo images stay in this browser and are not uploaded. A logo requires high
            error correction and is limited to 12% of the QR width.
          </p>
          <label>
            QR expiration (optional)
            <input
              type="datetime-local"
              value={toLocalDateTime(design.expiresAt)}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                setDesign((current) => ({
                  ...current,
                  expiresAt: event.target.value
                    ? new Date(event.target.value).toISOString()
                    : null,
                }))
              }
            />
          </label>
          <p className="small muted">
            QR expiration disables the QR-marked entry path only; the underlying short
            URL remains usable directly.
          </p>
          <label>
            Raster resolution
            <select
              value={resolution}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                setResolution(Number(event.target.value))
              }
            >
              <option value={512}>512 px</option>
              <option value={1024}>1024 px</option>
              <option value={2048}>2048 px</option>
              <option value={4096}>4096 px</option>
            </select>
          </label>
          <div className="actions">
            <button
              className="button secondary"
              type="button"
              disabled={busy || !generated.svg}
              onClick={() => void saveDesign()}
            >
              Save design
            </button>
          </div>
        </section>

        <section className="panel form-stack qr-preview-panel">
          <h3>Live preview</h3>
          {generated.svg ? (
            <Image
              className="qr-preview-image"
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(generated.svg)}`}
              alt={`QR code for ${selected?.shortUrl ?? "short URL"}`}
              width={320}
              height={320}
              unoptimized
            />
          ) : (
            <p role="alert" className="error">
              {generated.error}
            </p>
          )}
          <div className="actions">
            <button
              className="button"
              type="button"
              disabled={busy || !generated.svg}
              onClick={() => void download("png")}
            >
              PNG
            </button>
            <button
              className="button secondary"
              type="button"
              disabled={busy || !generated.svg}
              onClick={() => void download("svg")}
            >
              SVG
            </button>
            <button
              className="button secondary"
              type="button"
              disabled={busy || !generated.svg}
              onClick={() => void download("jpg")}
            >
              JPG
            </button>
            <button
              className="button secondary"
              type="button"
              disabled={busy || !generated.svg}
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
          {message && (
            <p role="status" className="success-text">
              {message}
            </p>
          )}
        </section>
      </div>

      <section className="panel form-stack">
        <div className="list-heading">
          <h3>Bulk QR export</h3>
          <span className="small muted">Up to 50 per ZIP</span>
        </div>
        <div className="qr-bulk-list">
          {links.slice(0, 100).map((link) => (
            <label className="qr-bulk-row" key={link.id}>
              <input
                type="checkbox"
                checked={selectedIds.includes(link.id)}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  setSelectedIds((current) =>
                    event.target.checked
                      ? [...current, link.id]
                      : current.filter((id) => id !== link.id),
                  )
                }
              />
              <span>{link.name}</span>
              <code>{link.slug}</code>
            </label>
          ))}
        </div>
        <button
          className="button secondary"
          type="button"
          disabled={busy || selectedIds.length === 0 || selectedIds.length > 50}
          onClick={() => void bulkZip()}
        >
          Export {selectedIds.length} selected QR codes as ZIP
        </button>
      </section>
    </div>
  );
}
