import { adminWrite, issue, jsonInput } from "@/lib/http";
import { parseCsv, parseXlsx, type ImportedUrlRow } from "@/lib/import-parsers";
import {
  BulkJobConflictError,
  BulkJobValidationError,
  createBulkJob,
  getBulkJob,
} from "@/lib/bulk-jobs";
import { logApiError } from "@/lib/diagnostics";
import { isObject } from "@/lib/validation";

export const runtime = "nodejs";

function parseRows(value: unknown): ImportedUrlRow[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 5_000) return null;
  const rows: ImportedUrlRow[] = [];
  for (let index = 0; index < value.length; index++) {
    const item = value[index];
    if (typeof item === "string") {
      rows.push({ destination: item.trim(), row: index + 1 });
      continue;
    }
    if (!isObject(item)) return null;
    const destination = item.destination ?? item.destination_url ?? item.url;
    const slug = item.slug ?? item.alias;
    const description = item.description ?? item.name;
    const tags = item.tags;
    if (
      typeof destination !== "string" ||
      (slug !== undefined &&
        slug !== null &&
        (typeof slug !== "string" || slug.length > 8_192)) ||
      (description !== undefined &&
        description !== null &&
        typeof description !== "string") ||
      (tags !== undefined &&
        (!Array.isArray(tags) || tags.some((tag) => typeof tag !== "string")))
    )
      return null;
    rows.push({
      destination: destination.trim(),
      slug: typeof slug === "string" ? slug.trim() || undefined : undefined,
      description:
        typeof description === "string"
          ? description.trim().slice(0, 120) || undefined
          : undefined,
      tags: Array.isArray(tags) ? (tags.slice(0, 20) as string[]) : undefined,
      row: index + 1,
    });
  }
  return rows;
}

async function parseSubmission(
  request: Request,
): Promise<{ rows: ImportedUrlRow[]; idempotencyKey: string } | Response> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    const idempotencyKey = form.get("idempotencyKey");
    if (!(file instanceof File) || file.size < 1 || file.size > 2 * 1024 * 1024)
      return issue("Choose a CSV or XLSX file up to 2 MB.", 400);
    if (typeof idempotencyKey !== "string")
      return issue("An idempotency key is required.", 400);
    const filename = file.name.toLowerCase();
    try {
      const rows = filename.endsWith(".csv")
        ? parseCsv(await file.text())
        : filename.endsWith(".xlsx")
          ? parseXlsx(Buffer.from(await file.arrayBuffer()))
          : null;
      if (!rows) return issue("Only CSV and XLSX files are supported.", 415);
      return { rows, idempotencyKey };
    } catch (error) {
      return issue(
        error instanceof Error ? error.message : "Could not parse import file.",
        400,
      );
    }
  }

  if (!contentType.includes("application/json"))
    return issue("Send JSON or a CSV/XLSX multipart upload.", 415);
  const parsed = await jsonInput(request, 2 * 1024 * 1024);
  if (parsed instanceof Response) return parsed;
  const value = parsed.value;
  if (!isObject(value) || typeof value.idempotencyKey !== "string")
    return issue("Provide rows and an idempotency key.", 400);
  const rows = parseRows(value.rows);
  return rows
    ? { rows, idempotencyKey: value.idempotencyKey }
    : issue("Submit between 1 and 5,000 valid URL rows.", 400);
}

export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const parsed = await parseSubmission(request);
  if (parsed instanceof Response) return parsed;
  try {
    const created = await createBulkJob(auth.email, parsed.rows, parsed.idempotencyKey);
    const job = await getBulkJob(created.id, auth.email);
    return Response.json(
      { job, reused: created.reused },
      {
        status: created.reused ? 200 : 201,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch (error) {
    if (error instanceof BulkJobValidationError) return issue(error.message, 400);
    if (error instanceof BulkJobConflictError) return issue(error.message, 409);
    logApiError("admin.bulk.jobs.create", error);
    return issue("Could not create import job.", 503);
  }
}
