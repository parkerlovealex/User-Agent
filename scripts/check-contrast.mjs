import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const source = await readFile(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");
const tokens = new Map();
for (const line of source.split(/\r?\n/)) {
  const match = /^\s*(--[a-z0-9-]+):\s*(.+?);/.exec(line);
  if (match?.[1] && match[2]) tokens.set(match[1], match[2].trim());
}

const namedColors = { darkslategray: [47, 79, 79] };
function resolveColor(name, visited = new Set()) {
  if (visited.has(name)) throw new Error(`Circular token: ${name}`);
  visited.add(name);
  const value = tokens.get(name);
  if (!value) throw new Error(`Missing token: ${name}`);
  if (value.startsWith("var(")) {
    const reference = /var\((--[a-z0-9-]+)\)/.exec(value);
    if (!reference?.[1]) throw new Error(`Invalid alias: ${name}`);
    return resolveColor(reference[1], visited);
  }
  const named = namedColors[value.toLowerCase()];
  if (named) return named;
  const hex = value.slice(1);
  const normalizedHex =
    hex.length === 3 ? [...hex].map((channel) => `${channel}${channel}`).join("") : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(normalizedHex))
    throw new Error(`Unsupported color value in ${name}: ${value}`);
  const number = Number.parseInt(normalizedHex, 16);
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
}

function linear(channel) {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}
function luminance(rgb) {
  return 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
}
function ratio(first, second) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return ((values[0] ?? 0) + 0.05) / ((values[1] ?? 0) + 0.05);
}

const pairs = [
  ["--color-text", "--color-neutral-0", 4.5],
  ["--color-text", "--color-neutral-100", 4.5],
  ["--color-muted", "--color-neutral-0", 4.5],
  ["--color-muted", "--color-neutral-100", 4.5],
  ["--color-link", "--color-neutral-0", 4.5],
  ["--color-link", "--color-neutral-100", 4.5],
  ["--color-on-brand", "--color-brand", 4.5],
  ["--color-success", "--color-neutral-0", 4.5],
  ["--color-success", "--color-neutral-100", 4.5],
  ["--color-warning", "--color-neutral-0", 4.5],
  ["--color-warning", "--color-neutral-100", 4.5],
  ["--color-error", "--color-neutral-0", 4.5],
  ["--color-error", "--color-neutral-100", 4.5],
  ["--color-info", "--color-neutral-0", 4.5],
  ["--color-info", "--color-neutral-100", 4.5],
  ["--color-focus", "--color-neutral-0", 3],
  ["--color-focus", "--color-neutral-100", 3],
  ["--color-border", "--color-neutral-0", 3],
  ["--color-border", "--color-neutral-100", 3],
];
let failures = 0;
process.stdout.write("WCAG contrast audit\n");
for (const [foreground, background, minimum] of pairs) {
  const value = ratio(resolveColor(foreground), resolveColor(background));
  const passed = value >= minimum;
  if (!passed) failures += 1;
  process.stdout.write(
    `${foreground} on ${background}: ${value.toFixed(2)}:1 ${passed ? "PASS" : "FAIL"} (minimum ${minimum}:1)\n`,
  );
}
if (failures > 0) {
  process.stderr.write(`${failures} contrast checks failed.\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("All configured contrast pairs passed.\n");
}
