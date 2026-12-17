import { adminWrite, issue, jsonInput } from "@/lib/http";
import { logApiError } from "@/lib/diagnostics";
import { isUuid } from "@/lib/validation";
import { bulkEditLinks, setLinkState } from "@/lib/link-lifecycle";

const bulkActions = [
  "activate",
  "deactivate",
  "archive",
  "recycle",
  "favorite",
  "unfavorite",
  "pin",
  "unpin",
  "restore_archive",
  "restore_recycle",
] as const;
export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const body = await jsonInput(request, 16000);
  if (body instanceof Response) return body;
  const value = body.value as Record<string, unknown>;
  if (
    !value ||
    !Array.isArray(value.ids) ||
    value.ids.length < 1 ||
    value.ids.length > 100 ||
    value.ids.some((id) => typeof id !== "string" || !isUuid(id))
  )
    return issue("Select between 1 and 100 valid Smartlinks.", 400);
  try {
    if (
      typeof value.action === "string" &&
      bulkActions.includes(value.action as (typeof bulkActions)[number])
    ) {
      const action =
        value.action === "activate"
          ? "status_active"
          : value.action === "deactivate"
            ? "status_inactive"
            : value.action;
      if (action === "status_active" || action === "status_inactive") {
        const count = await bulkEditLinks(
          value.ids,
          { status: action === "status_active" ? "active" : "inactive" },
          auth.email,
        );
        return Response.json({ updated: count });
      }
      let count = 0;
      for (const id of value.ids)
        if (
          await setLinkState(
            id,
            action as Parameters<typeof setLinkState>[1],
            auth.email,
          )
        )
          count++;
      return Response.json({ updated: count });
    }
    const changes = value.changes as Record<string, unknown> | undefined;
    if (!changes || typeof changes !== "object" || Array.isArray(changes))
      return issue("Provide a bulk action or edit values.", 400);
    const allowed = [
      "status",
      "expiresAt",
      "expiresTimezone",
      "maxVisits",
      "maxCompletedVisits",
      "singleUse",
      "isFavorite",
      "isPinned",
      "folderName",
      "tags",
    ];
    if (Object.keys(changes).some((key) => !allowed.includes(key)))
      return issue("Unsupported bulk edit field.", 400);
    const parsed: Record<string, unknown> = { ...changes };
    if (
      parsed.status !== undefined &&
      parsed.status !== "active" &&
      parsed.status !== "inactive"
    )
      return issue("Invalid status.", 400);
    if (parsed.expiresAt !== undefined && parsed.expiresAt !== null) {
      if (
        typeof parsed.expiresAt !== "string" ||
        !/(?:Z|[+-]\d{2}:\d{2})$/i.test(parsed.expiresAt)
      )
        return issue("Expiration must include a timezone offset.", 400);
      const d = new Date(parsed.expiresAt);
      if (Number.isNaN(d.getTime())) return issue("Invalid expiration date.", 400);
      parsed.expiresAt = d.toISOString();
    }
    if (parsed.expiresTimezone !== undefined) {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: String(parsed.expiresTimezone) });
      } catch {
        return issue("Invalid timezone.", 400);
      }
    }
    for (const key of ["maxVisits", "maxCompletedVisits"])
      if (
        parsed[key] !== undefined &&
        parsed[key] !== null &&
        (!Number.isSafeInteger(parsed[key]) ||
          Number(parsed[key]) < 1 ||
          Number(parsed[key]) > 10_000_000)
      )
        return issue("Invalid usage cap.", 400);
    for (const key of ["singleUse", "isFavorite", "isPinned"])
      if (parsed[key] !== undefined && typeof parsed[key] !== "boolean")
        return issue("Invalid boolean value.", 400);
    if (
      parsed.folderName !== undefined &&
      parsed.folderName !== null &&
      (typeof parsed.folderName !== "string" || parsed.folderName.trim().length > 80)
    )
      return issue("Invalid folder name.", 400);
    if (
      parsed.tags !== undefined &&
      (!Array.isArray(parsed.tags) ||
        parsed.tags.length > 20 ||
        parsed.tags.some((t) => typeof t !== "string" || t.trim().length > 40))
    )
      return issue("Invalid tags.", 400);
    if (Object.keys(parsed).length === 0)
      return issue("Choose at least one field to change.", 400);
    const updated = await bulkEditLinks(value.ids, parsed as never, auth.email);
    return Response.json({ updated });
  } catch (error) {
    logApiError("admin.smartlinks.bulk.post", error);
    return issue("Bulk Smartlink update failed.", 503);
  }
}
