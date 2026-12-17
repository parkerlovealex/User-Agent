import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const read = (path) => readFile(path, "utf8");
const catalog = "src/app/admin/(console)/catalog/page.tsx";
const research = "src/app/admin/(console)/catalog/research/page.tsx";
const navPath = "src/components/admin-nav.tsx";

const [
  catalogPage,
  researchPage,
  nav,
  modelPage,
  launcher,
  generator,
  shortener,
  devicesPage,
  recordsPage,
] = await Promise.all([
  read(catalog),
  read(research),
  read(navPath),
  read("src/app/admin/(console)/catalog/[modelCode]/page.tsx"),
  read("src/components/external-app-launcher.tsx"),
  read("src/components/link-generator.tsx"),
  read("src/components/public-shortener-form.tsx"),
  read("src/app/admin/(console)/devices/page.tsx"),
  read("src/app/admin/(console)/records/page.tsx"),
]);

const required = [
  [
    catalogPage,
    /function catalogRecordHref\(modelCode: string\): string/,
    "dynamic model-code route is a string helper",
  ],
  [
    catalogPage,
    /const pageHref = \(n: number\): string/,
    "dynamic catalog pagination helper returns a string",
  ],
  [
    catalogPage,
    /<a href=\{catalogRecordHref\(device\.model_code\)\}>/,
    "dynamic model-code destination uses a native anchor",
  ],
  [
    catalogPage,
    /<a href=\{pageHref\(page - 1\)\}>/,
    "dynamic previous-page destination uses a native anchor",
  ],
  [
    catalogPage,
    /<a href=\{pageHref\(page \+ 1\)\}>/,
    "dynamic next-page destination uses a native anchor",
  ],
  [
    catalogPage,
    /<Link className="button compact secondary" href="\/admin\/catalog\/research">/,
    "static research route uses Next Link",
  ],
  [
    researchPage,
    /function recordHref\(modelCode: string\): string/,
    "research model-code route helper returns a string",
  ],
  [
    researchPage,
    /<a href=\{recordHref\(/,
    "research model-code destinations use native anchors",
  ],
  [
    researchPage,
    /<a\s+href=\{candidate\.source_url\}/,
    "external research sources use native anchors",
  ],
  [
    modelPage,
    /<a\s+href=\{safeSourceUrl\(item\?\.source_url\)!\}/,
    "external catalog evidence uses native anchors",
  ],
  [
    launcher,
    /<a[\s\S]{0,160}href=\{fallbackUrl\}/,
    "external app fallback uses a native anchor",
  ],
  [
    generator,
    /selected\.linkStatus/,
    "Link Generator displays the honest app handoff verification status",
  ],
  [
    shortener,
    /<a[\s\S]{0,160}href=\{created\.shortUrl\}/,
    "generated short URL uses a native anchor",
  ],
  [
    devicesPage,
    /const pageHref = \(n: number\): string =>/,
    "device pagination helper returns a string href",
  ],
  [
    devicesPage,
    /new URLSearchParams\(params\)/,
    "device pagination preserves the current query parameters",
  ],
  [
    devicesPage,
    /return `\/admin\/devices\?\$\{query\.toString\(\)\}`;/,
    "device pagination serializes its path and query as a string",
  ],
  [
    devicesPage,
    /<a href=\{pageHref\(page - 1\)\}>/,
    "device previous-page href remains a native dynamic anchor",
  ],
  [
    devicesPage,
    /<a href=\{pageHref\(page \+ 1\)\}>/,
    "device next-page href remains a native dynamic anchor",
  ],
  [
    recordsPage,
    /function pageHref\(n: number\): string/,
    "record pagination helper returns a string href",
  ],
  [
    recordsPage,
    /return `\/admin\/records\?\$\{p\.toString\(\)\}`;/,
    "record pagination serializes its path and query as a string",
  ],
  [
    recordsPage,
    /<a href=\{pageHref\(page - 1\)\}>/,
    "record previous-page href remains a native dynamic anchor",
  ],
  [
    recordsPage,
    /<a href=\{pageHref\(page \+ 1\)\}>/,
    "record next-page href remains a native dynamic anchor",
  ],
  [
    nav,
    /import type \{ Route \} from "next";/,
    "admin navigation imports Next.js Route",
  ],
  [
    nav,
    /import type \{ LucideIcon \} from "lucide-react";/,
    "admin navigation imports the icon component type",
  ],
  [
    nav,
    /as const satisfies ReadonlyArray<\{\s*path: Route;\s*label: string;\s*icon: LucideIcon;\s*\}>/,
    "admin navigation path, label and icon fields are type-checked",
  ],
  [nav, /\{label\}/, "admin navigation renders each retained label"],
  [
    nav,
    /<Link[\s\S]{0,900}href=\{path\}/,
    "static admin navigation routes use typed Next Link",
  ],
];

const failures = required.filter(([content, pattern]) => !pattern.test(content));
const sourceRoot = "src";

async function collectTsx(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await collectTsx(path)));
    else if (entry.isFile() && path.endsWith(".tsx")) files.push(path);
  }
  return files;
}

const tsxFiles = await collectTsx(sourceRoot);
for (const file of tsxFiles) {
  const content = await read(file);
  const openingTags = content.match(/<Link\b[\s\S]*?>/g) ?? [];
  for (const tag of openingTags) {
    const href = tag.match(/\bhref=\{([\s\S]*?)\}/);
    if (!href) continue;
    const expression = href[1].trim();
    // The admin sidebar is a fixed, compile-time route table. Its values are
    // explicitly checked against Next's Route type above.
    if (file === navPath && expression === "path") continue;
    failures.push([
      null,
      `dynamic href must use a native anchor (${file}: ${expression.slice(0, 80)})`,
    ]);
  }
}

if (failures.length) {
  for (const [, label] of failures) process.stderr.write(`FAIL: ${label}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(
    `Catalog/navigation route policy passed (${required.length + 1} assertions; ${tsxFiles.length} TSX files scanned).\n`,
  );
}
