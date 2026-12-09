import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { neon } from "@neondatabase/serverless";

function splitStatements(source) {
  return source
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

async function applyMigration(sql, filename) {
  const migrationPath = resolve(process.cwd(), "db/migrations", filename);
  const source = await readFile(migrationPath, "utf8");
  for (const statement of splitStatements(source)) {
    await sql.query(`${statement};`);
  }
  process.stdout.write(`Applied ${filename}.\n`);
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    process.stderr.write("DATABASE_URL is required.\n");
    process.exitCode = 1;
    return;
  }

  const sql = neon(connectionString);
  const directory = resolve(process.cwd(), "db/migrations");
  const migrations = (await readdir(directory))
    .filter((filename) => /^\d{4}_[a-z0-9_-]+\.sql$/.test(filename))
    .sort();
  for (const migration of migrations) await applyMigration(sql, migration);
  process.stdout.write(`Applied ${migrations.length} migration files.\n`);
}

await main();
