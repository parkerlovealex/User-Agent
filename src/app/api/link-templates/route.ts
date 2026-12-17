import { getDatabase } from "@/lib/database";
import { logApiError } from "@/lib/diagnostics";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await getDatabase().query(
      `SELECT template_id FROM smartlink_link_templates
       WHERE enabled=true AND publication_status='enabled'
       ORDER BY category,name`,
    );
    return Response.json(
      { enabledTemplateIds: rows.map((row) => String(row.template_id)) },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    logApiError("public.link-templates.list", error);
    return Response.json(
      {
        error:
          "The link catalogue is unavailable. Apply the pending database migrations and try again.",
        enabledTemplateIds: [],
      },
      {
        status: 503,
        headers: { "Cache-Control": "private, no-store, max-age=0" },
      },
    );
  }
}
