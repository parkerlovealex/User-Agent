import { test, expect } from "@playwright/test";
import { deflateRawSync } from "node:zlib";
import { parseCsv, parseXlsx } from "../src/lib/import-parsers";

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let index = 0; index < 8; index++)
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function zip(entries: Record<string, string>) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const file = Buffer.from(content);
    const compressed = deflateRawSync(file);
    const filename = Buffer.from(name);
    const crc = crc32(file);
    const local = Buffer.alloc(30 + filename.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(file.length, 22);
    local.writeUInt16LE(filename.length, 26);
    filename.copy(local, 30);
    locals.push(local, compressed);
    const central = Buffer.alloc(46 + filename.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(file.length, 24);
    central.writeUInt16LE(filename.length, 28);
    central.writeUInt32LE(offset, 42);
    filename.copy(central, 46);
    centrals.push(central);
    offset += local.length + compressed.length;
  }
  const centralBytes = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBytes, end]);
}

const workbook = {
  "xl/workbook.xml":
    '<workbook xmlns:r="r"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":
    '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/sharedStrings.xml":
    "<sst><si><t>destination_url</t></si><si><t>custom_slug</t></si><si><t>https://example.com</t></si><si><t>Ab3d</t></si></sst>",
};
const sheet =
  '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c></row></sheetData></worksheet>';

test("CSV import parses aliases, descriptions, tags and quoted commas", () => {
  const rows = parseCsv(
    'destination_url,custom_slug,description,tags\nhttps://example.com/a,Ab3d,"Landing, page","news, summer"\nhttps://example.org,beta,Second,other',
  );
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({
    destination: "https://example.com/a",
    slug: "Ab3d",
    description: "Landing, page",
    tags: ["news", "summer"],
    row: 2,
  });
});

test("CSV parser rejects unterminated quotes, malformed quoted cells, missing URL columns and excess rows", () => {
  expect(() => parseCsv('url,description\n"https://example.com,broken')).toThrow(
    /unterminated/,
  );
  expect(() => parseCsv('url,description\n"https://example.com"oops,broken')).toThrow(
    /after a quoted cell/,
  );
  expect(() => parseCsv('url\nhttps://example.com"bad')).toThrow(/begin a quoted cell/);
  expect(() => parseCsv("name,tags\nExample,news")).toThrow(/Required column/);
  expect(() =>
    parseCsv(
      "url\n" +
        Array.from(
          { length: 5_001 },
          (_, index) => `https://example.com/${index}`,
        ).join("\n"),
    ),
  ).toThrow(/5,000/);
});

test("XLSX import reads the first worksheet and rejects formulas", () => {
  const rows = parseXlsx(zip({ ...workbook, "xl/worksheets/sheet1.xml": sheet }));
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ destination: "https://example.com", slug: "Ab3d" });
  expect(() =>
    parseXlsx(
      zip({
        ...workbook,
        "xl/worksheets/sheet1.xml": sheet.replace("<v>2</v>", "<f>1+1</f><v>2</v>"),
      }),
    ),
  ).toThrow(/Formulas/);
});

test("XLSX parser rejects traversal paths and macro-enabled workbooks", () => {
  expect(() =>
    parseXlsx(
      zip({
        ...workbook,
        "xl/_rels/workbook.xml.rels":
          '<Relationships><Relationship Id="rId1" Target="../worksheets/sheet1.xml"/></Relationships>',
        "xl/worksheets/sheet1.xml": sheet,
      }),
    ),
  ).toThrow(/path is invalid/);
  expect(() =>
    parseXlsx(
      zip({
        ...workbook,
        "xl/vbaProject.bin": "macro",
        "xl/worksheets/sheet1.xml": sheet,
      }),
    ),
  ).toThrow(/Macro-enabled/);
});
