import { adminWrite, issue, jsonInput } from "@/lib/http";
import { isUuid } from "@/lib/validation";
import {
  duplicateLink,
  permanentlyDeleteLink,
  setLinkState,
} from "@/lib/link-lifecycle";
import { logApiError } from "@/lib/diagnostics";

const actions = [
  "archive",
  "restore_archive",
  "recycle",
  "restore_recycle",
  "favorite",
  "unfavorite",
  "pin",
  "unpin",
  "duplicate",
  "permanent_delete",
] as const;
type Action = (typeof actions)[number];
function isAction(value: unknown): value is Action {
  return typeof value === "string" && (actions as readonly string[]).includes(value);
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid Smartlink ID.", 400);
  const body = await jsonInput(request, 512);
  if (body instanceof Response) return body;
  const action = (body.value as { action?: unknown } | null)?.action;
  if (!isAction(action)) return issue("Unknown lifecycle action.", 400);
  try {
    if (action === "duplicate") {
      const created = await duplicateLink(id, auth.email);
      return created
        ? Response.json(created, { status: 201 })
        : issue("Could not duplicate this link.", 409);
    }
    if (action === "permanent_delete") {
      return (await permanentlyDeleteLink(id, auth.email))
        ? Response.json({ ok: true })
        : issue("Only recycled links can be permanently deleted.", 409);
    }
    return (await setLinkState(id, action, auth.email))
      ? Response.json({ ok: true })
      : issue("Smartlink not found or action not allowed.", 404);
  } catch (error) {
    logApiError("admin.smartlinks.state.post", error);
    return issue("Could not update Smartlink state.", 503);
  }
}
