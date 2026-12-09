import { NextResponse, type NextRequest } from "next/server";
import { getAdminSessionFromRequest } from "@/lib/admin-auth";
import { deleteAdminRecord, isValidRecordId } from "@/lib/admin-data";
import { isSameOrigin } from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: NextRequest, context: RouteContext) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Request origin rejected." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  const session = await getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  const { id } = await context.params;
  if (!isValidRecordId(id)) {
    return NextResponse.json(
      { error: "Invalid record identifier." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const deleted = await deleteAdminRecord(id, session.email);
    if (!deleted) {
      return NextResponse.json(
        { error: "Record not found." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { deleted: true },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch {
    return NextResponse.json(
      { error: "The record could not be deleted. Please retry." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
