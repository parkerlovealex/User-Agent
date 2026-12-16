import { verifyOpening } from "@/lib/opening";
import { destinationUrl } from "@/lib/validation";
import { issue } from "@/lib/http";
import { getDatabase } from "@/lib/database";
import { recordQrCompletedVisit, recordServerOnlyClick } from "@/lib/collection";
import { logApiError } from "@/lib/diagnostics";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  try {
    const opening = verifyOpening(query.get("opening"), "opening");
    if (!opening) return issue("This opening is invalid or expired.", 404);

    if (query.get("noscript") === "1") {
      let target = await recordServerOnlyClick(opening, request.headers);
      if (!target) {
        const expired = await getDatabase().query(
          `SELECT CASE WHEN (expires_at IS NOT NULL AND expires_at<=clock_timestamp())
              OR (scheduled_end_at IS NOT NULL AND scheduled_end_at<=clock_timestamp())
            THEN expired_destination ELSE NULL END AS target
           FROM smartlinks WHERE id=$1::uuid AND link_revision=$2::integer`,
          [opening.link, opening.linkRevision],
        );
        target = destinationUrl(expired[0]?.target);
      }
      if (!target) return issue("This link is unavailable.", 404);
      if (query.get("qr") === "1") {
        await recordQrCompletedVisit(opening.link).catch((error) => {
          logApiError("continue.qr-attribution", error);
          return false;
        });
      }
      return new Response(null, {
        status: 302,
        headers: {
          Location: target,
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    }

    const isCancellationFallback = query.get("cancel") === "1";
    if (query.get("fallback") !== "1" && !isCancellationFallback)
      return issue("A completed opening or an explicit fallback is required.", 403);
    const rows = await getDatabase()`SELECT CASE
        WHEN (s.expires_at IS NOT NULL AND s.expires_at<=clock_timestamp()) OR (s.scheduled_end_at IS NOT NULL AND s.scheduled_end_at<=clock_timestamp()) THEN s.expired_destination
        WHEN s.max_completed_visits IS NOT NULL AND s.completed_visits>=s.max_completed_visits
          THEN s.usage_limit_destination
        WHEN ${isCancellationFallback}::boolean THEN s.fallback_url
        ELSE s.destination_url
      END AS redirect_url
      FROM smartlinks s CROSS JOIN smartlink_settings c
      WHERE s.id=${opening.link}::uuid AND s.status='active' AND s.archived_at IS NULL AND s.deleted_at IS NULL
        AND s.security_status NOT IN ('quarantined','blocked') AND c.singleton
        AND s.link_revision=${opening.linkRevision}::integer AND c.revision=${opening.revision}::integer
        AND (s.scheduled_start_at IS NULL OR s.scheduled_start_at<=clock_timestamp())
        AND (s.single_use=false OR s.redeemed_at IS NULL)`;
    const target = destinationUrl(rows[0]?.redirect_url);
    if (!target) return issue("This link is unavailable.", 404);
    return new Response(null, {
      status: 302,
      headers: {
        Location: target,
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    logApiError("continue.get", error);
    return issue("The link is temporarily unavailable.", 503);
  }
}
