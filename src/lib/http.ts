import { getAdminSessionFromRequest } from "./admin-auth";
import { isSameOrigin } from "./request-security";
import { readBoundedJson } from "./request-body";

export function issue(message: string, status: number) {
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function adminRead(request: Request) {
  return (
    (await getAdminSessionFromRequest(request)) ??
    issue("Authentication required.", 401)
  );
}
export async function adminWrite(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  return (
    (await getAdminSessionFromRequest(request)) ??
    issue("Authentication required.", 401)
  );
}
export async function jsonInput(request: Request, limit: number) {
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
    "application/json"
  )
    return issue("Send JSON.", 415);
  try {
    return { value: await readBoundedJson(request, limit) };
  } catch {
    return issue("Invalid or oversized JSON.", 400);
  }
}

export async function deletionConfirmed(request: Request, id: string) {
  const parsed = await jsonInput(request, 180);
  if (parsed instanceof Response) return false;
  const value = parsed.value;
  return (
    !!value &&
    typeof value === "object" &&
    Object.keys(value).length === 1 &&
    "confirm" in value &&
    value.confirm === id
  );
}
