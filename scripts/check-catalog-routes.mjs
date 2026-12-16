import { readFile } from "node:fs/promises";

const path = "src/app/admin/(console)/catalog/page.tsx";
const source = await readFile(path, "utf8");
const researchPage = await readFile(
  "src/app/admin/(console)/catalog/research/page.tsx",
  "utf8",
);
const nav = await readFile("src/components/admin-nav.tsx", "utf8");
const required = [
  [source, /import type \{ Route \} from "next";/, "Next.js Route type import"],
  [source, /function catalogRecordHref\(modelCode: string\): Route/, "typed model-code route helper"],
  [source, /const pageHref = \(n: number\): Route/, "typed pagination route helper"],
  [source, /href=\{catalogRecordHref\(device\.model_code\)\}/, "typed model-code Link destination"],
  [source, /<Link href=\{pageHref\(page - 1\)\}>/, "typed previous-page Link destination"],
  [source, /<Link href=\{pageHref\(page \+ 1\)\}>/, "typed next-page Link destination"],
  [source, /href="\/admin\/catalog\/research"/, "static research dashboard Link destination"],
  [researchPage, /function recordHref\(modelCode: string\): Route/, "typed model-code Link helper in research review"],
  [nav, /path: "\/admin\/catalog\/research"/, "research dashboard admin navigation entry"],
];

const failures = required.filter(([content, pattern]) => !pattern.test(content));
if (/<Link\b[\s\S]{0,200}?href=\{`/.test(source)) {
  failures.push([null, "no untyped template-string Link destinations"]);
}
if (failures.length) {
  for (const [, label] of failures) process.stderr.write(`FAIL: ${label}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("Catalog typed-route regression check passed (9 assertions).\n");
}
