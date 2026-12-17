import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const sourceRoot = join(process.cwd(), "src");
const sourceFiles = [];

function walk(directory) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) {
      walk(path);
    } else if (/\.(?:ts|tsx|js|mjs)$/.test(name)) {
      sourceFiles.push(path);
    }
  }
}

walk(sourceRoot);

const failures = [];
let queryTemplates = 0;

for (const path of sourceFiles) {
  const source = readFileSync(path, "utf8");
  for (const match of source.matchAll(/`([\s\S]*?)`/g)) {
    const query = match[1];
    if (!/\$\d+\s*::/.test(query)) continue;
    queryTemplates += 1;

    const casts = new Map();
    for (const cast of query.matchAll(
      /\$(\d+)\s*::\s*([a-zA-Z_][\w]*(?:\s*\([^)]*\))?(?:\s*\[\])?)/g,
    )) {
      const parameter = cast[1];
      const type = cast[2].replace(/\s+/g, "").toLowerCase();
      const types = casts.get(parameter) ?? new Set();
      types.add(type);
      casts.set(parameter, types);
    }

    for (const [parameter, types] of casts) {
      if (types.size > 1) {
        failures.push(
          `${relative(process.cwd(), path)}: bind $${parameter} has ` +
            `conflicting explicit casts: ${[...types].join(", ")}`,
        );
      }
    }
  }
}

const lifecyclePath = join(sourceRoot, "lib", "link-lifecycle.ts");
const lifecycleSource = readFileSync(lifecyclePath, "utf8");
const folderStatements = [
  ...lifecycleSource.matchAll(
    /INSERT\s+INTO\s+smartlink_folders\s*\(\s*name\s*,\s*created_by\s*\)([\s\S]*?)RETURNING\s+id/gi,
  ),
];

if (folderStatements.length !== 2) {
  failures.push(
    `src/lib/link-lifecycle.ts: expected 2 folder-creation statements, ` +
      `found ${folderStatements.length}`,
  );
}

for (const [index, match] of folderStatements.entries()) {
  const statement = match[0];
  if (
    !/SELECT\s+\$1::varchar\s*,\s*\$2::text/i.test(statement) ||
    !/WHERE\s+\$1::varchar\s+IS\s+NOT\s+NULL/i.test(statement) ||
    /\$1::text/i.test(statement)
  ) {
    failures.push(
      `src/lib/link-lifecycle.ts: folder-creation statement ${index + 1} ` +
        "must bind name consistently as varchar and created_by as text",
    );
  }
}

const normalizedLifecycle = lifecycleSource.replace(/\s+/g, " ");
const lifecycleFolderLookup =
  "folder_id=CASE WHEN $18::varchar IS NULL THEN NULL ELSE " +
  "(SELECT id FROM smartlink_folders WHERE parent_id IS NULL " +
  "AND name=$18::varchar) END";
const bulkFolderLookup =
  "folder_id=CASE WHEN $13::boolean THEN " +
  "(SELECT id FROM smartlink_folders WHERE parent_id IS NULL " +
  "AND name=$14::varchar) ELSE folder_id END";
if (
  !normalizedLifecycle.includes(lifecycleFolderLookup) ||
  !normalizedLifecycle.includes(bulkFolderLookup)
) {
  failures.push(
    "src/lib/link-lifecycle.ts: lifecycle and bulk folder lookups " +
      "must bind folder names as varchar",
  );
}

const rollbackStart = lifecycleSource.indexOf(
  "export async function rollbackLinkDestination",
);
const rollbackEnd = lifecycleSource.indexOf(
  "export async function setLinkState",
  rollbackStart,
);
const rollbackSource = lifecycleSource.slice(rollbackStart, rollbackEnd);
if (
  rollbackStart < 0 ||
  rollbackEnd < 0 ||
  !/WHERE id=\$2::bigint/.test(rollbackSource) ||
  !/\(\$2::bigint\)::text/.test(rollbackSource) ||
  /\$2::text/.test(rollbackSource)
) {
  failures.push(
    "src/lib/link-lifecycle.ts: rollback revision ID must keep a bigint bind " +
      "and cast the typed bigint to text only for its reason label",
  );
}

// Critical transactional paths use numbered SQL binds. Require an explicit
// PostgreSQL cast at every occurrence so NULL/JSON/polymorphic contexts cannot
// leave a parameter type unresolved (SQLSTATE 42P18).
const criticalBindFiles = [
  "src/lib/collection.ts",
  "src/lib/link-lifecycle.ts",
  "src/lib/smartlinks.ts",
  "src/lib/admin-auth.ts",
  "src/lib/admin-mfa.ts",
  "src/lib/rate-limit.ts",
  "src/app/api/qr/events/route.ts",
  "src/app/api/admin/qr/events/route.ts",
  "src/app/api/admin/qr/design/route.ts",
  "src/app/api/collect/route.ts",
  "src/app/api/continue/route.ts",
  "src/app/api/consent/route.ts",
  "src/app/api/shortlink/password/route.ts",
  "src/app/api/admin/security/checks/route.ts",
  "src/app/api/admin/security/domains/route.ts",
  "src/app/api/admin/security/quarantine/[id]/route.ts",
  "src/app/api/admin/security/deletion-requests/[id]/route.ts",
  "src/app/api/admin/security/mfa/route.ts",
  "src/app/api/admin/sessions/route.ts",
  "src/app/api/admin/audit/route.ts",
  "src/app/api/privacy/deletion-requests/route.ts",
  "src/app/api/maintenance/security/route.ts",
];

for (const relativePath of criticalBindFiles) {
  const path = join(process.cwd(), relativePath);
  const source = readFileSync(path, "utf8");
  const lines = source.split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    if (/^\s*(?:\/\/|\*|--)/.test(line)) continue;
    for (const match of line.matchAll(/\$(\d+)(?!\d)(?!\s*::)/g)) {
      failures.push(
        `${relativePath}:${index + 1}: SQL bind $${match[1]} needs an explicit PostgreSQL cast`,
      );
    }
  }
}

// jsonb_build_object is polymorphic. A bound value used only here (especially
// nullable text/boolean/UUID values) must have a concrete type at the callsite.
for (const relativePath of criticalBindFiles) {
  const path = join(process.cwd(), relativePath);
  const lines = readFileSync(path, "utf8").split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    if (!line.includes("jsonb_build_object")) continue;
    for (const match of line.matchAll(/\$\{([^{}]+)\}/g)) {
      const expression = match[1].trim();
      // Nested template interpolation for the quarantine event name is not a
      // jsonb_build_object argument; the actor value on that line is checked.
      if (expression === "action") continue;
      const suffix = line.slice(match.index + match[0].length);
      if (!/^\s*::\s*[a-zA-Z_]/.test(suffix)) {
        failures.push(
          `${relativePath}:${index + 1}: polymorphic jsonb_build_object bind ` +
            `\${${expression}} needs an explicit SQL cast`,
        );
      }
    }
  }
}

if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(
    `SQL bind-type audit passed: ${sourceFiles.length} source files, ` +
      `${queryTemplates} parameterized templates; all critical QR/collection/lifecycle/security binds are explicitly typed, ` +
      `and polymorphic JSONB arguments are checked.\n`,
  );
}
