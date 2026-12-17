import { createHash, createHmac } from "node:crypto";
import type { APIRequestContext, TestInfo } from "@playwright/test";
import { neon } from "@neondatabase/serverless";

export function publicShortenerTestScope(
  testInfo: Pick<
    TestInfo,
    | "project"
    | "testId"
    | "repeatEachIndex"
    | "retry"
    | "workerIndex"
    | "parallelIndex"
  >,
): string {
  const project = testInfo.project.name
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "-")
    .slice(0, 20) || "project";
  const testHash = createHash("sha256")
    .update(
      `${testInfo.testId}:${testInfo.repeatEachIndex}:${testInfo.retry}:` +
        `${testInfo.workerIndex}:${testInfo.parallelIndex}`,
    )
    .digest("hex")
    .slice(0, 24);
  return `${project}-${testHash}`;
}

export async function resetTestPublicShortenerBuckets(
  options: { required?: boolean; scope?: string; request?: APIRequestContext } = {},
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

  if (
    options.scope !== undefined &&
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(options.scope)
  ) {
    throw new Error("Invalid test-only public shortener reset scope.");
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
        const scopePrefix = options.scope
          ? `playwright:${runId}:case:${options.scope}:`
          : `playwright:${runId}:`;
        const bucketKey = `${scopePrefix}${key}:${ip}`;
        hashes.push(
          createHmac("sha256", secret)
            .update(`${windowStart}:${bucketKey}`)
            .digest("hex"),
        );
      }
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
      `Failed to reset test public shortener buckets (request fixture state: ${requestState}).`,
      { cause: error },
    );
  }
}
