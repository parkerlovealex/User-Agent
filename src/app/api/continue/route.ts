import { verifyOpening } from "@/lib/opening";
import { destinationUrl } from "@/lib/validation";
import { issue } from "@/lib/http";
import { getDatabase } from "@/lib/database";
import { recordServerOnlyClick } from "@/lib/collection";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  try {
    const opening = verifyOpening(query.get("opening"), "opening");
    if (!opening) return issue("This opening is invalid or expired.", 404);

    if (query.get("noscript") === "1") {
      const target = await recordServerOnlyClick(opening, request.headers);
      if (!target) return issue("This link is unavailable.", 404);
      return new Response(null, {
        status: 302,
        headers: {
          Location: target,
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    }

    const rows = await getDatabase()`SELECT s.destination_url,
      CASE WHEN s.source='public_shortener' THEN s.destination_url ELSE s.fallback_url END AS fallback_url
      FROM smartlinks s CROSS JOIN smartlink_settings c
      WHERE s.id=${opening.link}::uuid AND s.status='active' AND c.singleton
        AND s.link_revision=${opening.linkRevision} AND c.revision=${opening.revision}`;
    const target = destinationUrl(
      query.get("fallback") === "1" ? rows[0]?.fallback_url : rows[0]?.destination_url,
    );
    if (!target) return issue("This link is unavailable.", 404);
    return new Response(null, {
      status: 302,
      headers: {
        Location: target,
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch {
    return issue("The link is temporarily unavailable.", 503);
  }
}
