import { createHmac } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { neon } from "@neondatabase/serverless";

export async function resetTestAdminLoginBuckets(
  options: { required?: boolean; request?: APIRequestContext } = {},
) {
  const databaseUrl = process.env.SMARTLINK_TEST_DATABASE_URL;
  const runId = process.env.SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN;
  const secret = process.env.SMARTLINK_TEST_RATE_LIMIT_SECRET;
  if (!databaseUrl || !runId || !secret) {
    if (options.required) {
      throw new Error(
        "Test login reset requires the disposable database, run UUID, and test rate-limit secret.",
      );
    }
    return;
  }
  const validRunId =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!validRunId.test(runId)) {
    throw new Error("Invalid SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN UUID.");
  }

  const windowMs = 15 * 60 * 1000;
  const currentWindow = Math.floor(Date.now() / windowMs) * windowMs;
  const testKeys = [
    `playwright:${runId}:admin-ip:unknown`,
    `playwright:${runId}:admin-account:owner@example.test`,
    `playwright:${runId}:admin-ip:203.0.113.81`,
    `playwright:${runId}:admin-account:secure-owner@example.test`,
  ];
  const hashes: string[] = [];
  for (const offset of [0, 1]) {
    const windowStart = currentWindow - offset * windowMs;
    for (const key of testKeys) {
      hashes.push(
        createHmac("sha256", secret)
          .update(`${windowStart}:${key}`)
          .digest("hex"),
      );
    }
  }

  const sql = neon(databaseUrl);
  try {
    await sql.query(
      "DELETE FROM rate_limit_buckets WHERE bucket_key_hash = ANY($1::character(64)[])",
      [hashes],
    );
  } catch (error) {
    const requestState = options.request
      ? await options.request
          .storageState()
          .then(
            (state) =>
              `${state.cookies.length} cookies, ${state.origins.length} origins`,
          )
          .catch(() => "unavailable")
      : "not supplied";
    throw new Error(
      `Failed to reset test admin login buckets (request fixture state: ${requestState}).`,
      { cause: error },
    );
  }
}
