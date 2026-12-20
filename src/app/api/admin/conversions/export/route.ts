import { adminRead } from "@/lib/http";
import { getDatabase } from "@/lib/database";
export async function GET(request: Request) {
  const auth = await adminRead(request);
  if (auth instanceof Response) return auth;
  const rows =
    await getDatabase()`SELECT c.id,g.name AS goal,c.link_id,c.click_id,c.value,c.currency,c.converted_at,c.idempotency_key
 FROM smartlink_conversions c JOIN conversion_goals g ON g.id=c.goal_id ORDER BY c.converted_at DESC LIMIT 10000`;
  const q = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const csv = [
    "id,goal,link_id,click_id,value,currency,converted_at,idempotency_key",
    ...rows.map((r) =>
      [
        r.id,
        r.goal,
        r.link_id,
        r.click_id,
        r.value,
        r.currency,
        r.converted_at,
        r.idempotency_key,
      ]
        .map(q)
        .join(","),
    ),
  ].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=smartlink-conversions.csv",
      "Cache-Control": "no-store",
    },
  });
}
