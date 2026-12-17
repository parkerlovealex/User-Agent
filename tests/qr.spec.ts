import { test, expect } from "@playwright/test";
import { encodeQr, qrSvg } from "../src/lib/qr";
import {
  buildEmailPayload,
  buildQrUtilityPayload,
  buildSmsPayload,
  buildTelephonePayload,
  buildVCardPayload,
  buildWifiPayload,
} from "../src/lib/qr-utilities";
import { parseQrDesign } from "../src/lib/qr-design";
import { qrPdfBlob, qrRasterBlob, zipStore } from "../src/components/qr-download";

function withMockCanvas<T>(run: () => Promise<T>) {
  const originalImage = Object.getOwnPropertyDescriptor(globalThis, "Image");
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const originalCreateObjectURL = Object.getOwnPropertyDescriptor(
    URL,
    "createObjectURL",
  );
  const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(
    URL,
    "revokeObjectURL",
  );
  class MockImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_value: string) {
      queueMicrotask(() => this.onload?.());
    }
  }
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ imageSmoothingEnabled: true, drawImage: () => undefined }),
    toBlob: (callback: (blob: Blob | null) => void, type = "image/png") => {
      callback(new Blob(["mock-image-bytes"], { type }));
    },
  };
  Object.defineProperty(globalThis, "Image", { configurable: true, value: MockImage });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => canvas },
  });
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: () => "blob:qr-test",
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: () => undefined,
  });
  return run().finally(() => {
    if (originalImage) Object.defineProperty(globalThis, "Image", originalImage);
    else Reflect.deleteProperty(globalThis, "Image");
    if (originalDocument)
      Object.defineProperty(globalThis, "document", originalDocument);
    else Reflect.deleteProperty(globalThis, "document");
    if (originalCreateObjectURL)
      Object.defineProperty(URL, "createObjectURL", originalCreateObjectURL);
    if (originalRevokeObjectURL)
      Object.defineProperty(URL, "revokeObjectURL", originalRevokeObjectURL);
  });
}

test("QR encoder produces valid-size matrices for all four correction levels", () => {
  for (const level of ["L", "M", "Q", "H"] as const) {
    const qr = encodeQr("https://example.com/Ab3d?qr=1", level);
    expect(qr.size).toBe(21 + (qr.version - 1) * 4);
    expect(qr.modules).toHaveLength(qr.size);
    expect(qr.modules.every((row) => row.length === qr.size)).toBeTruthy();
  }
  expect(() => encodeQr("https://example.com", "invalid" as never)).toThrow(
    /correction level/,
  );
});

test("QR SVG preserves quiet zone, contrast and rejects unsafe colors and oversized payloads", () => {
  const qr = encodeQr("https://example.com/Ab3d", "M");
  const svg = qrSvg(qr, {
    foreground: "#111827",
    background: "#ffffff",
    cornerColor: "#111827",
    quietZone: 4,
    dot: "square",
    cornerPattern: "square",
  });
  expect(svg).toContain("viewBox=");
  expect(svg).toContain("#111827");
  expect(svg).not.toMatch(/<script|onload=/i);
  expect(() =>
    qrSvg(qr, { foreground: "red;fill:url(javascript:)", background: "#ffffff" }),
  ).toThrow();
  expect(() => qrSvg(qr, { foreground: "#eeeeee", background: "#ffffff" })).toThrow(
    /4.5:1/,
  );
  expect(() => encodeQr("x".repeat(300), "H")).toThrow(/supports up to/);
});

test("logo placement is capped and requires high error correction", () => {
  const medium = encodeQr("https://example.com/Ab3d", "M");
  const high = encodeQr("https://example.com/Ab3d", "H");
  const logo = `data:image/png;base64,${Buffer.from("test-logo").toString("base64")}`;
  expect(() => qrSvg(medium, { logoDataUrl: logo, logoScale: 0.1 })).toThrow(
    /high error correction/,
  );
  expect(() => qrSvg(high, { logoDataUrl: logo, logoScale: 0.13 })).toThrow(/12%/);
  expect(qrSvg(high, { logoDataUrl: logo, logoScale: 0.1 })).toContain("<image");
});

test("short TOTP provisioning URI fits the built-in QR encoder", () => {
  const uri = "otpauth://totp/CPA?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
  expect(encodeQr(uri, "L").size).toBeGreaterThan(0);
});

test("PNG, JPG and print PDF exports produce the requested MIME types", async () => {
  const svg = qrSvg(encodeQr("https://example.com/qr-export", "H"));
  await withMockCanvas(async () => {
    const png = await qrRasterBlob(svg, "png", 1_024);
    const jpg = await qrRasterBlob(svg, "jpg", 2_048);
    const pdf = await qrPdfBlob(svg);
    expect(png.type).toBe("image/png");
    expect(jpg.type).toBe("image/jpeg");
    expect(pdf.type).toBe("application/pdf");
    expect(await pdf.text()).toContain("%PDF-1.4");
  });
});

test("bulk QR ZIP is a valid store archive and enforces the file-count cap", async () => {
  const archive = await zipStore([
    { name: "Ab3d.svg", blob: new Blob(["<svg/>"]) },
    { name: "Cdf4.svg", blob: new Blob(["<svg/>"]) },
  ]);
  const bytes = new Uint8Array(await archive.arrayBuffer());
  expect(archive.type).toBe("application/zip");
  expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
  await expect(
    zipStore(
      Array.from({ length: 51 }, (_, index) => ({
        name: `qr-${index}.svg`,
        blob: new Blob(["x"]),
      })),
    ),
  ).rejects.toThrow(/1–50/);
});

test("QR utility payloads cover Wi-Fi, vCard, email, SMS and telephone locally", () => {
  const wifi = buildWifiPayload({
    ssid: "Office;Guest",
    password: "p@ssword123",
    security: "WPA",
    hidden: true,
  });
  expect(wifi).toContain("S:Office\\;Guest");
  expect(wifi).toContain("H:true");
  expect(
    buildVCardPayload({
      fullName: "Muse",
      phone: "+880 1700 000000",
      email: "muse@example.test",
      organization: "NEXORA",
    }),
  ).toContain("BEGIN:VCARD");
  expect(
    buildEmailPayload({ email: "hello@example.test", subject: "Hello world" }),
  ).toContain("mailto:hello@example.test?subject=Hello+world");
  expect(buildSmsPayload({ phone: "+880 1700 000000", message: "Hi" })).toBe(
    "SMSTO:+8801700000000:Hi",
  );
  expect(buildTelephonePayload("+880 1700 000000")).toBe("tel:+8801700000000");
  expect(buildQrUtilityPayload("telephone", { phone: "+8801700000000" })).toBe(
    "tel:+8801700000000",
  );
  expect(() =>
    buildWifiPayload({ ssid: "Office", password: "short", security: "WPA" }),
  ).toThrow(/8–63/);
  expect(
    buildWifiPayload({ ssid: "Legacy", password: "abcde", security: "WEP" }),
  ).toContain("T:WEP");
  expect(() => buildEmailPayload({ email: "not-an-email" })).toThrow(/valid email/);
});

test("QR design accepts an optional ISO expiry and rejects malformed dates", () => {
  const design = parseQrDesign({
    template: "classic",
    expiresAt: "2030-01-01T00:00:00.000Z",
  });
  expect(design?.expiresAt).toBe("2030-01-01T00:00:00.000Z");
  expect(parseQrDesign({ template: "classic", expiresAt: "not-a-date" })).toBeNull();
});
