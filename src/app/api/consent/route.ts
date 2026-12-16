import { isSameOrigin } from "@/lib/request-security";
import { fallbackForLink, recordChoice } from "@/lib/collection";
import { acceptOpening, fallbackOpening, verifyOpening } from "@/lib/opening";
import { isObject, onlyKeys } from "@/lib/validation";
import { issue, jsonInput } from "@/lib/http";
import { readBoundedText } from "@/lib/request-body";
import { logApiError } from "@/lib/diagnostics";

async function formInput(request: Request) {
  try {
    const fields = new URLSearchParams(await readBoundedText(request, 5000));
    if (
      fields.size !== 2 ||
      !["decline", "cancel"].includes(fields.get("decision") ?? "") ||
      !fields.has("opening")
    )
      return issue("Invalid choice.", 400);
    return { value: Object.fromEntries(fields) };
  } catch {
    return issue("Invalid or oversized form.", 400);
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return issue("Request origin rejected.", 403);
  const form =
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ===
    "application/x-www-form-urlencoded";
  const input = form ? await formInput(request) : await jsonInput(request, 5000);
  if (input instanceof Response) return input;
  const { value } = input;
  if (
    !isObject(value) ||
    !onlyKeys(value, ["opening", "decision"]) ||
    typeof value.opening !== "string" ||
    (value.decision !== "accept" &&
      value.decision !== "decline" &&
      !(form && value.decision === "cancel"))
  )
    return issue("Invalid choice.", 400);

  const decision: "accept" | "decline" =
    value.decision === "accept" ? "accept" : "decline";
  const home = new URL("/", request.url);
  try {
    const opening = verifyOpening(value.opening, "opening");
    if (!opening) {
      if (form) {
        const expiredOpening = fallbackOpening(value.opening);
        const fallback = expiredOpening ? await fallbackForLink(expiredOpening.link, expiredOpening.linkRevision) : null;
        return Response.redirect(fallback ?? home, 303);
      }
      return issue("This opening is invalid or expired.", 403);
    }
    const choice = await recordChoice(opening, decision);
    if (form) {
      const fallback = await fallbackForLink(opening.link, opening.linkRevision);
      return fallback
        ? Response.redirect(fallback, 303)
        : issue("This link is unavailable.", 404);
    }
    if (choice.limited) return issue("Too many requests.", 429);
    if (!choice.applied || !choice.fallback)
      return issue("This opening is unavailable or already used.", 409);
    if (decision === "accept")
      return Response.json({ grant: acceptOpening(opening) }, { headers: { "Cache-Control": "private, no-store" } });
    const redirectTarget = await fallbackForLink(opening.link, opening.linkRevision);
    if (!redirectTarget) return issue("This link is unavailable.", 404);
    return Response.json({ redirect: redirectTarget }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    logApiError("consent.post", error);
    if (form) {
      try {
        const expiredOpening = fallbackOpening(value.opening);
        const fallback = expiredOpening ? await fallbackForLink(expiredOpening.link, expiredOpening.linkRevision) : null;
        if (fallback) return Response.redirect(fallback, 303);
      } catch {
        /* No trusted destination can be resolved. */
      }
      return Response.redirect(home, 303);
    }
    return issue("Collection is unavailable.", 503);
  }
}
