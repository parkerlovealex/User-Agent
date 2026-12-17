import { adminWrite, issue, jsonInput } from "@/lib/http";
import { isUuid, destinationUrl } from "@/lib/validation";
import { updateLinkLifecycle, type LifecycleInput } from "@/lib/link-lifecycle";
import { logApiError } from "@/lib/diagnostics";

function dateValue(value: unknown): string | null | undefined {
  if (value === null || value === "") return null;
  if (
    typeof value !== "string" ||
    value.length > 64 ||
    !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
  )
    return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}
function timezoneValue(value: unknown): string | null {
  if (typeof value !== "string" || value.length < 1 || value.length > 80) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return null;
  }
}
function limitValue(value: unknown): number | null | undefined {
  if (value === null || value === "") return null;
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > 10_000_000
  )
    return undefined;
  return value;
}
function destinationValue(value: unknown): string | null | undefined {
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  return destinationUrl(value) ?? undefined;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid Smartlink ID.", 400);
  const body = await jsonInput(request, 12000);
  if (body instanceof Response) return body;
  const v = body.value as Record<string, unknown>;
  const allowed = [
    "expiresAt",
    "expiresTimezone",
    "expirationMessage",
    "expiredDestination",
    "scheduledStartAt",
    "scheduledEndAt",
    "scheduledTimezone",
    "maxVisits",
    "maxCompletedVisits",
    "usageLimitDestination",
    "usageLimitMessage",
    "password",
    "clearPassword",
    "singleUse",
    "isFavorite",
    "isPinned",
    "folderName",
    "tags",
    "privateNotes",
  ];
  if (
    !v ||
    typeof v !== "object" ||
    Array.isArray(v) ||
    Object.keys(v).some((key) => !allowed.includes(key))
  )
    return issue("Invalid lifecycle settings.", 400);
  const expiresAt = dateValue(v.expiresAt);
  const scheduledStartAt = dateValue(v.scheduledStartAt);
  const scheduledEndAt = dateValue(v.scheduledEndAt);
  const expiresTimezone = timezoneValue(v.expiresTimezone);
  const scheduledTimezone = timezoneValue(v.scheduledTimezone);
  const maxVisits = limitValue(v.maxVisits);
  const maxCompletedVisits = limitValue(v.maxCompletedVisits);
  const expiredDestination = destinationValue(v.expiredDestination);
  const usageLimitDestination = destinationValue(v.usageLimitDestination);
  const tags = v.tags;
  const folderName = v.folderName === null || v.folderName === "" ? null : v.folderName;
  const password =
    v.clearPassword === true
      ? null
      : typeof v.password === "string" && v.password.length
        ? v.password
        : undefined;
  if (
    expiresAt === undefined ||
    scheduledStartAt === undefined ||
    scheduledEndAt === undefined ||
    !expiresTimezone ||
    !scheduledTimezone ||
    maxVisits === undefined ||
    maxCompletedVisits === undefined ||
    expiredDestination === undefined ||
    usageLimitDestination === undefined ||
    typeof v.expirationMessage !== "string" ||
    v.expirationMessage.length > 500 ||
    typeof v.usageLimitMessage !== "string" ||
    v.usageLimitMessage.length > 500 ||
    typeof v.singleUse !== "boolean" ||
    typeof v.isFavorite !== "boolean" ||
    typeof v.isPinned !== "boolean" ||
    (folderName !== null &&
      (typeof folderName !== "string" || folderName.trim().length > 80)) ||
    !Array.isArray(tags) ||
    tags.length > 20 ||
    tags.some((tag) => typeof tag !== "string" || tag.trim().length > 40) ||
    typeof v.privateNotes !== "string" ||
    v.privateNotes.length > 2000 ||
    (v.password !== undefined && typeof v.password !== "string") ||
    (v.clearPassword !== undefined && typeof v.clearPassword !== "boolean") ||
    (typeof password === "string" && (password.length < 8 || password.length > 128)) ||
    (scheduledStartAt &&
      scheduledEndAt &&
      new Date(scheduledEndAt) <= new Date(scheduledStartAt))
  )
    return issue(
      "Check dates, timezones, limits, destinations, password and tags.",
      400,
    );
  const input: LifecycleInput = {
    expiresAt,
    expiresTimezone,
    expirationMessage: v.expirationMessage,
    expiredDestination,
    scheduledStartAt,
    scheduledEndAt,
    scheduledTimezone,
    maxVisits,
    maxCompletedVisits,
    usageLimitDestination,
    usageLimitMessage: v.usageLimitMessage,
    password,
    singleUse: v.singleUse,
    isFavorite: v.isFavorite,
    isPinned: v.isPinned,
    folderName: typeof folderName === "string" ? folderName.trim() : null,
    tags: tags as string[],
    privateNotes: v.privateNotes,
  };
  try {
    const updated = await updateLinkLifecycle(id, input, auth.email);
    return updated
      ? Response.json({ ok: true })
      : issue("Smartlink not found or in recycle bin.", 404);
  } catch (error) {
    logApiError("admin.smartlinks.lifecycle.patch", error);
    return issue("Could not save lifecycle settings.", 503);
  }
}
