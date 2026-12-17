import { inflateRawSync } from "node:zlib";

export type ImportedUrlRow = {
  destination: string;
  slug?: string;
  description?: string;
  tags?: string[];
  row: number;
};

const MAX_FILE = 2 * 1024 * 1024;
const MAX_EXPANDED = 8 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 200;
const MAX_ROWS = 5_000;
const MAX_CELL = 8_192;

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_, digits: string) => {
      const point = Number(digits);
      return Number.isInteger(point) && point >= 0 && point <= 0x10ffff
        ? String.fromCodePoint(point)
        : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, digits: string) => {
      const point = Number.parseInt(digits, 16);
      return Number.isInteger(point) && point >= 0 && point <= 0x10ffff
        ? String.fromCodePoint(point)
        : "";
    });
}

export function parseCsv(text: string): ImportedUrlRow[] {
  if (new TextEncoder().encode(text).length > MAX_FILE)
    throw new Error("CSV file is larger than 2 MB.");

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let afterQuote = false;
  const source = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
        afterQuote = true;
      } else {
        cell += char;
      }
    } else if (afterQuote) {
      if (char === ",") {
        row.push(cell);
        cell = "";
        afterQuote = false;
      } else if (char === "\n" || char === "\r") {
        if (char === "\r" && source[i + 1] === "\n") i++;
        row.push(cell);
        if (row.some((value) => value.trim())) rows.push(row);
        row = [];
        cell = "";
        afterQuote = false;
      } else if (char !== " " && char !== "\t") {
        throw new Error("CSV has unexpected characters after a quoted cell.");
      }
    } else if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === '"') {
      throw new Error("CSV quote characters must begin a quoted cell.");
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
    if (cell.length > MAX_CELL)
      throw new Error(
        `A CSV cell exceeds the ${MAX_CELL.toLocaleString()}-character limit.`,
      );
    if (rows.length > MAX_ROWS + 1)
      throw new Error(`Import is limited to ${MAX_ROWS.toLocaleString()} data rows.`);
  }

  if (quoted) throw new Error("CSV contains an unterminated quoted cell.");
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  if (rows.length < 2)
    throw new Error("CSV needs a header row and at least one data row.");
  return mapRows(rows);
}

function mapRows(rows: string[][]): ImportedUrlRow[] {
  if (rows.length > MAX_ROWS + 1)
    throw new Error(`Import is limited to ${MAX_ROWS.toLocaleString()} data rows.`);
  const headers = rows[0].map((value) =>
    value
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_"),
  );
  const destinationIndex = headers.findIndex((value) =>
    ["destination_url", "destination", "url", "long_url"].includes(value),
  );
  if (destinationIndex < 0)
    throw new Error("Required column missing: destination_url (or url).");
  const slugIndex = headers.findIndex((value) =>
    ["slug", "alias", "custom_slug"].includes(value),
  );
  const descriptionIndex = headers.findIndex((value) =>
    ["description", "internal_description", "name"].includes(value),
  );
  const tagsIndex = headers.findIndex((value) => value === "tags");
  return rows.slice(1).map((values, index) => ({
    destination: (values[destinationIndex] ?? "").trim(),
    slug: slugIndex >= 0 ? (values[slugIndex] ?? "").trim() || undefined : undefined,
    description:
      descriptionIndex >= 0
        ? (values[descriptionIndex] ?? "").trim().slice(0, 120) || undefined
        : undefined,
    tags:
      tagsIndex >= 0
        ? [
            ...new Set(
              (values[tagsIndex] ?? "")
                .split(/[;,]/)
                .map((value) => value.trim().toLowerCase())
                .filter(Boolean),
            ),
          ].slice(0, 20)
        : undefined,
    row: index + 2,
  }));
}

function safeEntryName(name: string): boolean {
  return (
    name.length > 0 &&
    !name.startsWith("/") &&
    !name.includes("\\") &&
    !name.split("/").some((segment) => segment === ".." || segment === ".") &&
    !name.includes("\0")
  );
}

function zipCrc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let index = 0; index < 8; index++)
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readZipEntries(bytes: Buffer): Map<string, Buffer> {
  if (bytes.length > MAX_FILE) throw new Error("XLSX file is larger than 2 MB.");
  if (bytes.length < 22) throw new Error("Invalid XLSX ZIP archive.");

  let eocd = -1;
  for (
    let index = bytes.length - 22;
    index >= Math.max(0, bytes.length - 65_558);
    index--
  ) {
    if (bytes.readUInt32LE(index) === 0x06054b50) {
      eocd = index;
      break;
    }
  }
  if (eocd < 0 || eocd + 22 > bytes.length)
    throw new Error("Invalid XLSX ZIP directory.");
  const diskNumber = bytes.readUInt16LE(eocd + 4);
  const directoryDisk = bytes.readUInt16LE(eocd + 6);
  const diskEntries = bytes.readUInt16LE(eocd + 8);
  const count = bytes.readUInt16LE(eocd + 10);
  const directorySize = bytes.readUInt32LE(eocd + 12);
  const directoryOffset = bytes.readUInt32LE(eocd + 16);
  const commentLength = bytes.readUInt16LE(eocd + 20);
  if (
    diskNumber !== 0 ||
    directoryDisk !== 0 ||
    diskEntries !== count ||
    count > MAX_ZIP_ENTRIES ||
    directoryOffset + directorySize > eocd ||
    eocd + 22 + commentLength > bytes.length
  )
    throw new Error("Unsupported or invalid XLSX ZIP directory.");

  const entries = new Map<string, Buffer>();
  let offset = directoryOffset;
  let expanded = 0;
  for (let index = 0; index < count; index++) {
    if (
      offset + 46 > directoryOffset + directorySize ||
      bytes.readUInt32LE(offset) !== 0x02014b50
    )
      throw new Error("Invalid XLSX central directory entry.");
    const flags = bytes.readUInt16LE(offset + 8);
    const method = bytes.readUInt16LE(offset + 10);
    const expectedCrc = bytes.readUInt32LE(offset + 16);
    const compressed = bytes.readUInt32LE(offset + 20);
    const uncompressed = bytes.readUInt32LE(offset + 24);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const extraLength = bytes.readUInt16LE(offset + 30);
    const entryCommentLength = bytes.readUInt16LE(offset + 32);
    const diskStart = bytes.readUInt16LE(offset + 34);
    const localOffset = bytes.readUInt32LE(offset + 42);
    const entryEnd = offset + 46 + nameLength + extraLength + entryCommentLength;
    if (entryEnd > directoryOffset + directorySize || diskStart !== 0)
      throw new Error("Invalid XLSX central directory bounds.");
    const name = bytes.toString("utf8", offset + 46, offset + 46 + nameLength);
    if (
      !safeEntryName(name) ||
      (flags & 1) !== 0 ||
      (flags & 0x40) !== 0 ||
      ![0, 8].includes(method) ||
      compressed === 0xffffffff ||
      uncompressed === 0xffffffff ||
      uncompressed > MAX_EXPANDED
    )
      throw new Error("Unsupported or unsafe XLSX entry.");
    expanded += uncompressed;
    if (expanded > MAX_EXPANDED) throw new Error("XLSX expands beyond the 8 MB limit.");
    if (
      localOffset + 30 > bytes.length ||
      bytes.readUInt32LE(localOffset) !== 0x04034b50
    )
      throw new Error("Invalid XLSX local file header.");
    const localFlags = bytes.readUInt16LE(localOffset + 6);
    const localMethod = bytes.readUInt16LE(localOffset + 8);
    const localNameLength = bytes.readUInt16LE(localOffset + 26);
    const localExtraLength = bytes.readUInt16LE(localOffset + 28);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataOffset + compressed;
    const localName = bytes.toString(
      "utf8",
      localOffset + 30,
      localOffset + 30 + localNameLength,
    );
    if (
      localFlags !== flags ||
      localMethod !== method ||
      localName !== name ||
      dataEnd > bytes.length
    )
      throw new Error("XLSX local and central ZIP headers do not match.");
    const compressedBytes = bytes.subarray(dataOffset, dataEnd);
    let data: Buffer;
    try {
      data =
        method === 0
          ? Buffer.from(compressedBytes)
          : inflateRawSync(compressedBytes, { maxOutputLength: MAX_EXPANDED });
    } catch {
      throw new Error("XLSX contains an invalid compressed entry.");
    }
    if (data.length !== uncompressed || zipCrc32(data) !== expectedCrc)
      throw new Error("XLSX entry size or checksum mismatch.");
    entries.set(name, data);
    offset = entryEnd;
  }
  return entries;
}

function sharedStrings(xml: string): string[] {
  return Array.from(xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g), (match) =>
    decodeXml(
      Array.from(
        match[1].matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g),
        (item) => item[1],
      ).join(""),
    ),
  );
}

function columnIndex(reference: string): number {
  const letters = /^[A-Z]+/i.exec(reference)?.[0]?.toUpperCase();
  if (!letters) throw new Error("XLSX contains an invalid cell reference.");
  let value = 0;
  for (const character of letters) value = value * 26 + character.charCodeAt(0) - 64;
  if (value < 1 || value > 16_384)
    throw new Error("XLSX worksheet exceeds the supported column range.");
  return value - 1;
}

export function parseXlsx(bytes: Buffer): ImportedUrlRow[] {
  const entries = readZipEntries(bytes);
  if ([...entries.keys()].some((name) => /vbaProject\.bin$/i.test(name)))
    throw new Error("Macro-enabled workbooks are not supported.");
  const workbook = entries.get("xl/workbook.xml")?.toString("utf8");
  const relationships = entries.get("xl/_rels/workbook.xml.rels")?.toString("utf8");
  if (!workbook || !relationships)
    throw new Error("XLSX workbook structure is incomplete.");
  if (/<!DOCTYPE|<!ENTITY/i.test(workbook + relationships))
    throw new Error("XLSX XML declarations are not supported.");
  const firstSheet = /<sheet\b[^>]*r:id="([^\"]+)"/i.exec(workbook)?.[1];
  if (!firstSheet) throw new Error("XLSX workbook has no worksheet.");
  const relationship = Array.from(
    relationships.matchAll(/<Relationship\b([^>]*)\/?\s*>/gi),
  ).find((match) =>
    new RegExp(`\\bId="${firstSheet.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`).test(
      match[1],
    ),
  );
  const target = relationship && /\bTarget="([^"]+)"/i.exec(relationship[1])?.[1];
  if (!target) throw new Error("XLSX first worksheet cannot be resolved.");
  const normalizedTarget = target.replace(/\\/g, "/");
  const sheetPath = normalizedTarget.startsWith("/")
    ? normalizedTarget.slice(1)
    : `xl/${normalizedTarget.replace(/^\.\//, "")}`;
  if (!safeEntryName(sheetPath) || !sheetPath.startsWith("xl/worksheets/"))
    throw new Error("XLSX worksheet path is invalid.");
  const sheet = entries.get(sheetPath)?.toString("utf8");
  if (!sheet) throw new Error("XLSX first worksheet is missing.");
  if (/<!DOCTYPE|<!ENTITY|<f(?:\s|\/|>)/i.test(sheet))
    throw new Error(
      "Formulas and external XML entities are not accepted. Import values only.",
    );
  const stringsXml = entries.get("xl/sharedStrings.xml")?.toString("utf8") ?? "";
  if (/<!DOCTYPE|<!ENTITY/i.test(stringsXml))
    throw new Error("XLSX shared-string XML declarations are not supported.");
  const strings = sharedStrings(stringsXml);
  const rows: string[][] = [];
  for (const rowMatch of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const values: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attributes = cellMatch[1];
      const body = cellMatch[2];
      const reference = /\br="([A-Z]+\d+)"/i.exec(attributes)?.[1];
      const type = /\bt="([^"]+)"/i.exec(attributes)?.[1];
      const index = columnIndex(reference ?? "A1");
      const rawValue =
        /<v>([\s\S]*?)<\/v>/i.exec(body)?.[1] ??
        Array.from(
          body.matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/gi),
          (item) => item[1],
        ).join("");
      const value =
        type === "s" ? (strings[Number(rawValue)] ?? "") : decodeXml(rawValue);
      if (value.length > MAX_CELL)
        throw new Error(
          `An XLSX cell exceeds the ${MAX_CELL.toLocaleString()}-character limit.`,
        );
      values[index] = value;
    }
    rows.push(values.map((value) => value ?? ""));
    if (rows.length > MAX_ROWS + 1)
      throw new Error(`Import is limited to ${MAX_ROWS.toLocaleString()} data rows.`);
  }
  if (!rows.length) throw new Error("XLSX first worksheet is empty.");
  return mapRows(rows);
}
