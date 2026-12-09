import { NextResponse, type NextRequest } from "next/server";
import { getAdminSessionFromRequest } from "@/lib/admin-auth";
import { buildVisitorCsv } from "@/lib/admin-csv";
import { getAdminRecords } from "@/lib/admin-data";
import { parseAdminFilters } from "@/lib/admin-filters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const EXPORT_LIMIT = 10000;

export async function GET(request: NextRequest) {
  if (!(await getAdminSessionFromRequest(request))) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const filters = parseAdminFilters(
      Object.fromEntries(request.nextUrl.searchParams.entries()),
    );
    const { records, total } = await getAdminRecords(
      { ...filters, page: 1 },
      EXPORT_LIMIT,
    );
    const csv = buildVisitorCsv(records);
    const response = new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="user-agent-visitors.csv"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Export-Truncated": total > records.length ? "true" : "false",
      },
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "CSV export is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
