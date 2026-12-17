export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

async function svgToCanvas(svg: string, resolution: number) {
  if (!Number.isInteger(resolution) || resolution < 256 || resolution > 4_096)
    throw new Error("Choose a QR export resolution between 256 and 4,096 pixels.");
  const image = new Image();
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("QR preview could not be rasterized."));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = resolution;
    canvas.height = resolution;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable.");
    context.imageSmoothingEnabled = false;
    context.drawImage(image, 0, 0, resolution, resolution);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function qrRasterBlob(
  svg: string,
  format: "png" | "jpg",
  resolution: number,
) {
  const boundedResolution = Math.max(256, Math.min(4_096, Math.floor(resolution)));
  const canvas = await svgToCanvas(svg, boundedResolution);
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("QR image export failed."))),
      format === "png" ? "image/png" : "image/jpeg",
      0.94,
    ),
  );
}

function concat(parts: Uint8Array[]) {
  const length = parts.reduce((total, part) => total + part.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

export async function qrPdfBlob(svg: string) {
  const canvas = await svgToCanvas(svg, 1_200);
  const jpg = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("PDF image conversion failed.")),
      "image/jpeg",
      0.98,
    ),
  );
  const imageBytes = new Uint8Array(await jpg.arrayBuffer());
  const encoder = new TextEncoder();
  const objects: Uint8Array[] = [];
  objects.push(encoder.encode("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"));
  objects.push(
    encoder.encode("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"),
  );
  objects.push(
    encoder.encode(
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    ),
  );
  objects.push(
    concat([
      encoder.encode(
        `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageBytes.length} >>\nstream\n`,
      ),
      imageBytes,
      encoder.encode("\nendstream\nendobj\n"),
    ]),
  );
  const content = "q\n500 0 0 500 47.5 171 cm\n/Im0 Do\nQ\n";
  objects.push(
    encoder.encode(
      `5 0 obj\n<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream\nendobj\n`,
    ),
  );
  const header = encoder.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const chunks: Uint8Array[] = [header];
  const offsets = [0];
  let position = header.length;
  for (const object of objects) {
    offsets.push(position);
    chunks.push(object);
    position += object.length;
  }
  const xrefOffset = position;
  const xref = [
    "xref\n0 6\n0000000000 65535 f \n",
    ...offsets
      .slice(1)
      .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`),
  ].join("");
  chunks.push(
    encoder.encode(
      `${xref}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
    ),
  );
  const pdfBytes = concat(chunks);
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let value = n;
    for (let k = 0; k < 8; k++)
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function u16(value: number) {
  return new Uint8Array([value & 255, (value >>> 8) & 255]);
}
function u32(value: number) {
  return new Uint8Array([
    value & 255,
    (value >>> 8) & 255,
    (value >>> 16) & 255,
    (value >>> 24) & 255,
  ]);
}

export async function zipStore(files: { name: string; blob: Blob }[]) {
  if (!files.length || files.length > 50)
    throw new Error("Bulk QR ZIP supports 1–50 files per archive.");
  const entries = await Promise.all(
    files.map(async (file) => ({
      name: file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120),
      data: new Uint8Array(await file.blob.arrayBuffer()),
    })),
  );
  const totalSize = entries.reduce((total, entry) => total + entry.data.length, 0);
  if (totalSize > 10 * 1024 * 1024)
    throw new Error("Bulk QR ZIP is limited to 10 MB of uncompressed files.");
  const names = new Set<string>();
  const encoder = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    if (!entry.name || names.has(entry.name))
      throw new Error("Bulk QR ZIP contains an empty or duplicate filename.");
    names.add(entry.name);
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const header = concat([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(entry.data.length),
      u32(entry.data.length),
      u16(name.length),
      u16(0),
      name,
    ]);
    local.push(header, entry.data);
    const directory = concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(entry.data.length),
      u32(entry.data.length),
      u16(name.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      name,
    ]);
    central.push(directory);
    offset += header.length + entry.data.length;
  }
  const centralBytes = concat(central);
  const localBytes = concat(local);
  const end = concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(entries.length),
    u16(entries.length),
    u32(centralBytes.length),
    u32(localBytes.length),
    u16(0),
  ]);
  return new Blob(
    [
      localBytes.buffer as ArrayBuffer,
      centralBytes.buffer as ArrayBuffer,
      end.buffer as ArrayBuffer,
    ],
    { type: "application/zip" },
  );
}
