import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "@neondatabase/serverless";

// One connection holds the lock through the whole upgrade. Each migration and its
// ledger entry commit together, including multi-statement functions and old SQL.
export async function applyMigrations(client) {
  const dir = resolve("db/migrations");
  const files = (await readdir(dir))
    .filter((f) => /^\d{4}_[a-z0-9_-]+\.sql$/.test(f))
    .sort();
  await client.query("SELECT pg_advisory_lock(193742, 0)");
  try {
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    for (const file of files) {
      const version = file.slice(0, -4);
      if (
        (
          await client.query("SELECT 1 FROM schema_migrations WHERE version = $1", [
            version,
          ])
        ).rowCount
      )
        continue;
      await client.query("BEGIN");
      try {
        await client.query(await readFile(resolve(dir, file), "utf8"));
        // 0003 creates its only settings row in this same, uncommitted transaction.
        // An installation with an existing 0003 ledger entry never enters here.
        if (
          file === "0003_smartlinks.sql" &&
          files.includes("0005_device_intelligence.sql")
        )
          await client.query(
            "UPDATE smartlink_settings SET retention_days=90 WHERE singleton",
          );
        await client.query(
          "INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING",
          [version],
        );
        await client.query("COMMIT");
        process.stdout.write(`Applied ${file}.\n`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(193742, 0)");
  }
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const connectionString =
    process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Set MIGRATION_DATABASE_URL or DATABASE_URL.");
  const direct = new URL(connectionString);
  if (direct.hostname.endsWith(".neon.tech"))
    direct.hostname = direct.hostname.replace("-pooler.", ".");
  const client = new Client({ connectionString: direct.href });
  await client.connect();
  try {
    await applyMigrations(client);
  } finally {
    await client.end();
  }
}
