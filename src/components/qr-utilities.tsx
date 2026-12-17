"use client";

import Image from "next/image";
import { useMemo, useState, type ChangeEvent } from "react";
import { downloadBlob } from "@/components/qr-download";
import { encodeQr, qrSvg } from "@/lib/qr";
import { buildQrUtilityPayload, type QrUtilityKind } from "@/lib/qr-utilities";

const kinds: Array<{ value: QrUtilityKind; label: string }> = [
  { value: "wifi", label: "Wi-Fi" },
  { value: "vcard", label: "Contact card" },
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS" },
  { value: "telephone", label: "Telephone" },
];

type DetectorResult = { rawValue?: string };
type LocalBarcodeDetector = new (options: { formats: string[] }) => {
  detect(source: ImageBitmap): Promise<DetectorResult[]>;
};

export function QrUtilities() {
  const [kind, setKind] = useState<QrUtilityKind>("wifi");
  const [fields, setFields] = useState<Record<string, string | boolean>>({
    ssid: "",
    password: "",
    security: "WPA",
    hidden: false,
    fullName: "",
    phone: "",
    email: "",
    organization: "",
    subject: "",
    body: "",
    message: "",
  });
  const [scanResult, setScanResult] = useState("");
  const [scanError, setScanError] = useState("");
  const [copied, setCopied] = useState(false);

  const generated = useMemo(() => {
    try {
      const payload = buildQrUtilityPayload(kind, fields);
      const svg = qrSvg(encodeQr(payload, "L"));
      return { payload, svg, error: "" };
    } catch (error) {
      return {
        payload: "",
        svg: "",
        error:
          error instanceof Error
            ? error.message
            : "Could not generate this QR code.",
      };
    }
  }, [kind, fields]);

  function update(key: string, value: string | boolean) {
    setFields((current) => ({ ...current, [key]: value }));
    setCopied(false);
  }

  async function readQr(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setScanResult("");
    setScanError("");
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setScanError("Choose an image smaller than 5 MB.");
      return;
    }

    const Detector = (window as unknown as {
      BarcodeDetector?: LocalBarcodeDetector;
    }).BarcodeDetector;
    if (!Detector) {
      setScanError(
        "Local QR decoding is not supported by this browser. Try a current Chromium-based browser. The image was not uploaded.",
      );
      return;
    }

    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file);
      const detector = new Detector({ formats: ["qr_code"] });
      const results = await detector.detect(bitmap);
      const value = results.find(
        (result) =>
          typeof result.rawValue === "string" && result.rawValue.length > 0,
      )?.rawValue;
      if (!value) setScanError("No QR code was found in this image.");
      else setScanResult(value);
    } catch {
      setScanError("The image could not be decoded locally.");
    } finally {
      bitmap?.close();
      event.target.value = "";
    }
  }

  async function copyResult() {
    if (!scanResult) return;
    try {
      await navigator.clipboard.writeText(scanResult);
      setCopied(true);
    } catch {
      setScanError(
        "Clipboard access was unavailable. Select and copy the decoded text manually.",
      );
    }
  }

  return (
    <section className="panel form-stack qr-utilities">
      <header>
        <h2>QR utilities</h2>
        <p className="small muted">
          Create local utility QR codes or decode an uploaded image in this
          browser. No QR content or image is sent to a third party.
        </p>
      </header>
      <div className="qr-studio-layout">
        <div className="form-stack">
          <label>
            QR type
            <select
              value={kind}
              onChange={(event) =>
                setKind(event.target.value as QrUtilityKind)
              }
            >
              {kinds.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          {kind === "wifi" ? (
            <>
              <label>
                Network name (SSID)
                <input
                  value={String(fields.ssid)}
                  maxLength={32}
                  onChange={(event) => update("ssid", event.target.value)}
                />
              </label>
              <label>
                Network password
                <input
                  type="password"
                  value={String(fields.password)}
                  maxLength={63}
                  onChange={(event) => update("password", event.target.value)}
                />
              </label>
              <label>
                Security
                <select
                  value={String(fields.security)}
                  onChange={(event) => update("security", event.target.value)}
                >
                  <option value="WPA">WPA/WPA2/WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Open network</option>
                </select>
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(fields.hidden)}
                  onChange={(event) => update("hidden", event.target.checked)}
                />
                Hidden network
              </label>
              <p className="small warning-text">
                Wi-Fi warning: anyone who obtains this QR image can read the
                encoded network name and password. Share it only with trusted
                people.
              </p>
            </>
          ) : null}
          {kind === "vcard" ? (
            <>
              <label>
                Full name
                <input
                  value={String(fields.fullName)}
                  maxLength={100}
                  onChange={(event) => update("fullName", event.target.value)}
                />
              </label>
              <label>
                Phone
                <input
                  value={String(fields.phone)}
                  maxLength={24}
                  onChange={(event) => update("phone", event.target.value)}
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  value={String(fields.email)}
                  maxLength={254}
                  onChange={(event) => update("email", event.target.value)}
                />
              </label>
              <label>
                Organization
                <input
                  value={String(fields.organization)}
                  maxLength={100}
                  onChange={(event) =>
                    update("organization", event.target.value)
                  }
                />
              </label>
            </>
          ) : null}
          {kind === "email" ? (
            <>
              <label>
                Email address
                <input
                  type="email"
                  value={String(fields.email)}
                  maxLength={254}
                  onChange={(event) => update("email", event.target.value)}
                />
              </label>
              <label>
                Subject
                <input
                  value={String(fields.subject)}
                  maxLength={100}
                  onChange={(event) => update("subject", event.target.value)}
                />
              </label>
              <label>
                Message
                <textarea
                  value={String(fields.body)}
                  maxLength={250}
                  rows={3}
                  onChange={(event) => update("body", event.target.value)}
                />
              </label>
            </>
          ) : null}
          {kind === "sms" ? (
            <>
              <label>
                Phone
                <input
                  value={String(fields.phone)}
                  maxLength={24}
                  onChange={(event) => update("phone", event.target.value)}
                />
              </label>
              <label>
                Message
                <textarea
                  value={String(fields.message)}
                  maxLength={180}
                  rows={3}
                  onChange={(event) => update("message", event.target.value)}
                />
              </label>
            </>
          ) : null}
          {kind === "telephone" ? (
            <label>
              Phone
              <input
                value={String(fields.phone)}
                maxLength={24}
                onChange={(event) => update("phone", event.target.value)}
              />
            </label>
          ) : null}
          {generated.error ? (
            <p role="alert" className="error">
              {generated.error}
            </p>
          ) : null}
          {generated.payload ? (
            <button
              type="button"
              className="button"
              onClick={() =>
                downloadBlob(
                  new Blob([generated.svg], {
                    type: "image/svg+xml;charset=utf-8",
                  }),
                  `qr-${kind}.svg`,
                )
              }
            >
              Download utility QR (SVG)
            </button>
          ) : null}
        </div>
        <div className="panel form-stack qr-preview-panel">
          <h3>Local preview</h3>
          {generated.svg ? (
            <Image
              className="qr-preview-image"
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(generated.svg)}`}
              alt={`${kind} QR code preview`}
              width={320}
              height={320}
              unoptimized
            />
          ) : (
            <p className="muted">Complete the required fields to preview.</p>
          )}
          {generated.payload ? (
            <details>
              <summary>Show encoded content</summary>
              <pre className="small">{generated.payload}</pre>
            </details>
          ) : null}
        </div>
      </div>
      <div className="divider" />
      <div className="form-stack">
        <h3>Local QR reader</h3>
        <p className="small muted">
          Select a QR image. Decoding happens locally using the browser-provided
          Barcode Detection API; the image is never uploaded.
        </p>
        <label>
          QR image
          <input type="file" accept="image/*" onChange={(event) => void readQr(event)} />
        </label>
        {scanError ? (
          <p role="alert" className="error">
            {scanError}
          </p>
        ) : null}
        {scanResult ? (
          <div className="panel form-stack">
            <label>
              Decoded content
              <textarea readOnly rows={3} value={scanResult} />
            </label>
            <button
              className="button secondary"
              type="button"
              onClick={() => void copyResult()}
            >
              {copied ? "Copied" : "Copy decoded content"}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
