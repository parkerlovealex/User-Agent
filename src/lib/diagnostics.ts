/**
 * Test-only structured diagnostics. Database details are not returned to
 * clients and are not emitted by production requests.
 */
type ErrorLike = Record<string, unknown>;

function errorObjects(root: unknown): ErrorLike[] {
  const found: ErrorLike[] = [];
  const seen = new Set<unknown>();
  const queue: unknown[] = [root];
  while (queue.length && found.length < 8) {
    const current = queue.shift();
    if (!current || typeof current !== "object" || seen.has(current)) continue;
    seen.add(current);
    const value = current as ErrorLike;
    found.push(value);
    if (value.cause && typeof value.cause === "object") queue.push(value.cause);
    if (Array.isArray(value.errors)) queue.push(...value.errors.slice(0, 4));
    if (value.originalError && typeof value.originalError === "object")
      queue.push(value.originalError);
  }
  return found;
}

export function logApiError(scope: string, error: unknown) {
  if (process.env.SMARTLINK_TEST_MODE !== "1") return;
  const fields = [
    "name",
    "message",
    "code",
    "severity",
    "detail",
    "hint",
    "constraint",
    "schema",
    "table",
    "column",
    "where",
    "position",
    "internalPosition",
    "internalQuery",
    "routine",
    "file",
    "line",
    "query",
    "stack",
  ] as const;
  const errors = errorObjects(error).map((value) => {
    const details: Record<string, string> = {};
    for (const field of fields) {
      const entry = value[field];
      if (typeof entry === "string" && entry.length) {
        // Do not emit bound parameter values; SQL text alone is sufficient.
        details[field] = entry
          .replace(/[\r\n]+/g, " ")
          .slice(0, field === "stack" ? 1800 : 1200);
      } else if (typeof entry === "number" && Number.isFinite(entry)) {
        details[field] = String(entry);
      }
    }
    if (
      typeof value.code === "string" &&
      /^[0-9A-Z]{5}$/.test(value.code)
    ) {
      details.sqlstate = value.code;
    }
    return details;
  });
  process.stderr.write(
    `[smartlink-test-api-error] ${JSON.stringify({ scope, errors })}\n`,
  );
}
