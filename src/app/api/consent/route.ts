import { isSameOrigin } from "@/lib/request-security";
import { fallbackForLink, recordChoice } from "@/lib/collection";
import { acceptOpening, fallbackLinkId, verifyOpening } from "@/lib/opening";
import { isObject, onlyKeys } from "@/lib/validation";
import { issue, jsonInput } from "@/lib/http";
import { readBoundedText } from "@/lib/request-body";

async function formInput(request: Request) {
  try {
    const fields = new URLSearchParams(await readBoundedText(request, 800));
    if (
      fields.size !== 2 ||
      fields.get("decision") !== "decline" ||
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
  const input = form ? await formInput(request) : await jsonInput(request, 800);
  if (input instanceof Response) return input;
  const { value } = input;
  if (
    !isObject(value) ||
    !onlyKeys(value, ["opening", "decision"]) ||
    typeof value.opening !== "string" ||
    (value.decision !== "accept" && value.decision !== "decline")
  )
    return issue("Invalid choice.", 400);
  try {
    const opening = verifyOpening(value.opening, "opening");
    if (!opening) {
      const id = form ? fallbackLinkId(value.opening) : null;
      const fallback = id ? await fallbackForLink(id) : null;
      return fallback
        ? Response.redirect(fallback, 303)
        : issue("This opening is invalid or expired.", 403);
    }
    const choice = await recordChoice(opening, value.decision);
    if (form) {
      const fallback = choice.fallback ?? (await fallbackForLink(opening.link));
      return fallback
        ? Response.redirect(fallback, 303)
        : issue("This link is unavailable.", 404);
    }
    if (choice.limited) return issue("Too many requests.", 429);
    if (!choice.applied || !choice.fallback)
      return issue("This opening is unavailable or already used.", 409);
    const result =
      value.decision === "accept"
        ? { grant: acceptOpening(opening) }
        : { redirect: choice.fallback };
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    if (form) {
      try {
        const id = fallbackLinkId(value.opening);
        const fallback = id ? await fallbackForLink(id) : null;
        if (fallback) return Response.redirect(fallback, 303);
      } catch {
        /* No trusted destination can be resolved. */
      }
      return new Response(
        "The link is temporarily unavailable. Please go back and try again.",
        {
          status: 503,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store",
          },
        },
      );
    }
    return issue("Collection is unavailable.", 503);
  }
}
