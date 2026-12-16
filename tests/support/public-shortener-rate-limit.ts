import { createHmac } from "node:crypto";
import { neon } from "@neondatabase/serverless";

export async function resetTestPublicShortenerBuckets(
  options: { required?: boolean } = {},
) {
  const databaseUrl = process.env.SMARTLINK_TEST_DATABASE_URL;
  const runId = process.env.SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN;
  const secret = process.env.SMARTLINK_TEST_RATE_LIMIT_SECRET;
  if (!databaseUrl || !runId || !secret) {
    if (options.required) {
      throw new Error(
        "Test public-shortener reset requires the disposable database, run UUID, " +
          "and test rate-limit secret.",
      );
    }
    return;
  }

  const validRunId =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!validRunId.test(runId)) {
    throw new Error("Invalid SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN UUID.");
  }

  const bucketWindows = [
    { key: "public-shortener-create", windowMs: 15 * 60 * 1000 },
    { key: "public-shortener-availability", windowMs: 60 * 1000 },
    { key: "public-shortener-report", windowMs: 60 * 60 * 1000 },
  ];
  const testIps = ["unknown", "203.0.113.81"];
  const hashes: string[] = [];

  for (const { key, windowMs } of bucketWindows) {
    const currentWindow = Math.floor(Date.now() / windowMs) * windowMs;
    for (const offset of [0, 1]) {
      const windowStart = currentWindow - offset * windowMs;
      for (const ip of testIps) {
        const bucketKey = `playwright:${runId}:${key}:${ip}`;
        hashes.push(
          createHmac("sha256", secret)
            .update(`${windowStart}:${bucketKey}`)
            .digest("hex"),
        );
      }
    }
  }

  const sql = neon(databaseUrl);
  await sql.query(
    "DELETE FROM rate_limit_buckets WHERE bucket_key_hash = ANY($1::character(64)[])",
    [hashes],
  );
}
