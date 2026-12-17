import { adminWrite, issue } from "@/lib/http";
import { parseCsv, parseXlsx } from "@/lib/import-parsers";
import { publicDestinationUrl } from "@/lib/shortener-rules";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size < 1 || file.size > 2 * 1024 * 1024)
      return issue("Choose a CSV or XLSX file up to 2 MB.", 400);
    const filename = file.name.toLowerCase();
    const rows = filename.endsWith(".csv")
      ? parseCsv(await file.text())
      : filename.endsWith(".xlsx")
        ? parseXlsx(Buffer.from(await file.arrayBuffer()))
        : null;
    if (!rows) return issue("Only CSV and XLSX files are supported.", 415);
    const invalid = rows.filter((row) => !publicDestinationUrl(row.destination)).length;
    const duplicateMap = new Set<string>();
    let duplicates = 0;
    for (const row of rows) {
      const normalized = row.destination.trim().toLowerCase();
      if (normalized && duplicateMap.has(normalized)) duplicates++;
      else if (normalized) duplicateMap.add(normalized);
    }
    return Response.json(
      {
        total: rows.length,
        invalid,
        duplicates,
        preview: rows.slice(0, 15),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return issue(
      error instanceof Error ? error.message : "Could not preview import file.",
      400,
    );
  }
}
