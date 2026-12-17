import { adminWrite, issue, jsonInput } from "@/lib/http";
import { createLink, linkInput } from "@/lib/smartlinks";
import { isObject } from "@/lib/validation";
export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const parsed = await jsonInput(request, 16000);
  if (parsed instanceof Response) return parsed;
  if (
    !isObject(parsed.value) ||
    !Array.isArray(parsed.value.urls) ||
    parsed.value.urls.length < 1 ||
    parsed.value.urls.length > 25 ||
    !parsed.value.urls.every((v) => typeof v === "string")
  )
    return issue("Submit between 1 and 25 URL strings.", 400);
  const rows: { line: number; status: string; message: string; slug?: string }[] = [];
  let created = 0;
  for (let i = 0; i < parsed.value.urls.length; i++) {
    const destination = parsed.value.urls[i] as string;
    const input = linkInput(
      { name: `Bulk link ${i + 1}`, destination_url: destination, status: "active" },
      true,
    );
    if (!input) {
      rows.push({ line: i + 1, status: "failed", message: "Invalid destination URL." });
      continue;
    }
    try {
      const link = await createLink(input);
      if (link) {
        created++;
        rows.push({
          line: i + 1,
          status: "created",
          message: "Created",
          slug: link.slug,
        });
      } else
        rows.push({
          line: i + 1,
          status: "failed",
          message: "Could not allocate a unique slug.",
        });
    } catch {
      rows.push({
        line: i + 1,
        status: "failed",
        message: "Database operation failed.",
      });
    }
  }
  return Response.json(
    { created, failed: rows.length - created, rows },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
