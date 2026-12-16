import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";

const root = process.cwd();
const sourceRoot = join(root, "src");
const tokenPath = join(sourceRoot, "styles", "tokens.css");
const allowedSpacing = new Set([
  "4px",
  "8px",
  "12px",
  "16px",
  "24px",
  "32px",
  "48px",
  "64px",
  "96px",
  "128px",
]);
const allowedType = new Set([
  "12px",
  "14px",
  "16px",
  "18px",
  "20px",
  "24px",
  "30px",
  "36px",
  "48px",
  "60px",
]);

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) results.push(...(await walk(path)));
    else if (extname(path) === ".css" && path !== tokenPath) results.push(path);
  }
  return results;
}

function checkTokenScale(source, prefix, allowed) {
  const errors = [];
  const scalePattern =
    prefix === "space"
      ? String.raw`^\s*--space-(?:[1-9]|10):\s*([^;]+);`
      : String.raw`^\s*--font-size-(?:12|14|16|18|20|24|30|36|48|60):\s*([^;]+);`;
  const expression = new RegExp(scalePattern);
  for (const line of source.split(/\r?\n/)) {
    const match = expression.exec(line);
    if (match?.[1] && !allowed.has(match[1].trim())) errors.push(line.trim());
  }
  return errors;
}

async function main() {
  const tokenSource = await readFile(tokenPath, "utf8");
  const errors = [
    ...checkTokenScale(tokenSource, "space", allowedSpacing),
    ...checkTokenScale(tokenSource, "font-size", allowedType),
  ];
  const tokenNames = [...tokenSource.matchAll(/^\s*(--[a-z0-9-]+):/gm)].map(
    (match) => match[1],
  );
  const count = (pattern) => tokenNames.filter((name) => pattern.test(name)).length;
  const expectedCounts = [
    [
      "neutral colors",
      count(/^--color-neutral-(?:0|100|200|300|400|500|600|700|800|900)$/),
      10,
    ],
    ["semantic colors", count(/^--color-(?:success|warning|error|info)$/), 4],
    ["brand colors", count(/^--color-brand$/), 1],
    ["spacing tokens", count(/^--space-(?:[1-9]|10)$/), 10],
    ["type-size tokens", count(/^--font-size-(?:12|14|16|18|20|24|30|36|48|60)$/), 10],
    ["radius tokens", count(/^--radius-/), 3],
    ["shadow tokens", count(/^--shadow-/), 3],
  ];
  for (const [label, actual, expected] of expectedCounts) {
    if (actual !== expected)
      errors.push(`${label}: expected ${expected}, found ${actual}`);
  }
  const cssFiles = await walk(sourceRoot);
  const rawColor = /#[0-9a-fA-F]{3,8}\b/;
  const rawLength = /(?<![\w-])\d+(?:\.\d+)?(?:px|rem)\b/;

  for (const file of cssFiles) {
    const source = await readFile(file, "utf8");
    for (const [index, line] of source.split(/\r?\n/).entries()) {
      if (rawColor.test(line))
        errors.push(`${relative(root, file)}:${index + 1}: raw color`);
      if (
        rawLength.test(line) &&
        !line.includes("@media") &&
        !/^\s*border(?:-[a-z-]+)?:\s*1px\b/.test(line)
      ) {
        errors.push(`${relative(root, file)}:${index + 1}: raw length`);
      }
    }
  }

  if (errors.length > 0) {
    process.stderr.write(`${errors.join("\n")}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    `Design token checks passed: ${cssFiles.length} CSS files checked; spacing and type scales are restricted to approved values.\n`,
  );
}

await main();
