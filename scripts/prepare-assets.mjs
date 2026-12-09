import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

const root = process.cwd();
const publicDirectory = resolve(root, "public");
const tokenPath = resolve(root, "src/styles/tokens.css");
const logoPath = resolve(publicDirectory, "logo.svg");
const fontPath = resolve(publicDirectory, "fonts/inter-latin-400.woff2");

function token(source, name) {
  const match = new RegExp(`--${name}:\\s*([^;]+);`).exec(source);
  if (!match?.[1]) throw new Error(`Missing design token: ${name}`);
  return match[1].trim();
}

function wrapIco(png) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header[6] = 32;
  header[7] = 32;
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(22, 18);
  return Buffer.concat([header, png]);
}

async function renderPng(svg, size, output) {
  await sharp(Buffer.from(svg))
    .resize(size, size, { fit: "contain" })
    .png()
    .toFile(output);
}

async function main() {
  const tokenSource = await readFile(tokenPath, "utf8");
  const brand = token(tokenSource, "color-brand");
  const surface = token(tokenSource, "color-neutral-0");
  const text = token(tokenSource, "color-neutral-700");
  const logo = (await readFile(logoPath, "utf8")).replaceAll("darkslategray", brand);
  const mark = logo
    .replace('viewBox="0 0 160 40"', 'viewBox="0 0 40 40"')
    .replace(/<text[\s\S]*?<\/text>/, "");

  await mkdir(resolve(publicDirectory, "fonts"), { recursive: true });
  await readFile(fontPath);
  await renderPng(mark, 180, resolve(publicDirectory, "apple-touch-icon.png"));
  await renderPng(mark, 192, resolve(publicDirectory, "icon-192.png"));
  await renderPng(mark, 512, resolve(publicDirectory, "icon-512.png"));
  const faviconPng = await sharp(Buffer.from(mark)).resize(32, 32).png().toBuffer();
  await writeFile(resolve(publicDirectory, "favicon.ico"), wrapIco(faviconPng));

  const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="${surface}"/><g transform="translate(160 235) scale(3.2)"><path d="M20 7V33M7 20H33" fill="none" stroke="${brand}" stroke-width="2.4" stroke-linecap="round"/><g fill="${brand}"><circle cx="20" cy="20" r="4.5"/><circle cx="20" cy="7" r="2.5"/><circle cx="33" cy="20" r="2.5"/><circle cx="20" cy="33" r="2.5"/><circle cx="7" cy="20" r="2.5"/></g></g><text x="390" y="295" fill="${brand}" font-family="Arial,sans-serif" font-size="76" font-weight="700">User-Agent</text><text x="395" y="365" fill="${text}" font-family="Arial,sans-serif" font-size="30">IP &amp; Browser Checker</text></svg>`;
  await sharp(Buffer.from(ogSvg))
    .png()
    .toFile(resolve(publicDirectory, "og-image.png"));
  process.stdout.write(
    "Public raster assets regenerated. The supplied Inter 400 font was checked and left unchanged.\n",
  );
}

await main();
