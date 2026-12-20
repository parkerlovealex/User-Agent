import { createHash } from "node:crypto";
import { verifyPostbackSignature } from "@/lib/postback-security.mjs";
import { getDatabase } from "@/lib/database";
import { logApiError } from "@/lib/diagnostics";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 8192)
      return Response.json({ error: "Payload too large." }, { status: 413 });
    const secret = request.headers.get("x-smartlink-secret") ?? "";
    const signature = request.headers.get("x-smartlink-signature") ?? "";
    const timestamp = request.headers.get("x-smartlink-timestamp") ?? "";
    const timestampSeconds = Number(timestamp);
    if (
      !/^\\d{10}$/.test(timestamp) ||
      !Number.isFinite(timestampSeconds) ||
      Math.abs(Date.now() / 1000 - timestampSeconds) > 300
    )
      return Response.json({ error: "Postback timestamp expired." }, { status: 401 });
    if (secret.length < 32 || !/^[a-f0-9]{64}$/i.test(signature))
      return new Response(null, { status: 401 });
    // Secret hash is checked before the HMAC; caller supplies the one-time secret.
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
    const payload = parsed as Record<string, unknown>;
    const goalIdForAuth = String(payload.goalId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(goalIdForAuth))
      return Response.json({ error: "Invalid goal." }, { status: 400 });
    const secretGoal =
      await getDatabase()`SELECT secret_hash,link_id,currency,enabled FROM conversion_goals WHERE id=${goalIdForAuth}::uuid`;
    if (
      !secretGoal.length ||
      !verifyPostbackSignature(
        secret,
        raw,
        timestamp,
        signature,
        String(secretGoal[0].secret_hash),
      )
    )
      return new Response(null, { status: 401 });
    const goalId = String(payload.goalId ?? ""),
      linkId = String(payload.linkId ?? "");
    const idempotencyKey = String(payload.idempotencyKey ?? "");
    if (
      !/^[0-9a-f-]{36}$/i.test(goalId) ||
      !/^[0-9a-f-]{36}$/i.test(linkId) ||
      !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)
    )
      return Response.json({ error: "Invalid attribution payload." }, { status: 400 });
    const db = getDatabase();
    const signatureHash = createHash("sha256").update(signature).digest("hex");
    const nonce =
      await db`INSERT INTO conversion_postback_nonces(goal_id,signature_hash,expires_at)
      VALUES(${goalId}::uuid,${signatureHash},now()+interval '10 minutes')
      ON CONFLICT(goal_id,signature_hash) DO NOTHING RETURNING goal_id`;
    if (!nonce.length)
      return Response.json({ error: "Postback replay rejected." }, { status: 409 });
    const bucket = createHash("sha256")
      .update(goalId + ":" + Math.floor(Date.now() / 60000))
      .digest("hex");
    const rate =
      await db`INSERT INTO conversion_postback_rate(bucket,requests,expires_at)
      VALUES(${bucket},1,now()+interval '2 minutes')
      ON CONFLICT(bucket) DO UPDATE SET requests=conversion_postback_rate.requests+1
      RETURNING requests`;
    if (Number(rate[0]?.requests) > 60) return new Response(null, { status: 429 });
    const goal = secretGoal;
    if (
      !goal.length ||
      !goal[0].enabled ||
      (goal[0].link_id && goal[0].link_id !== linkId)
    )
      return new Response(null, { status: 404 });
    const value = payload.value === undefined ? null : Number(payload.value);
    const currency = String(payload.currency ?? goal[0].currency).toUpperCase();
    const clickId = payload.clickId == null ? null : String(payload.clickId);
    if (clickId !== null && !/^[0-9a-f-]{36}$/i.test(clickId))
      return Response.json({ error: "Invalid click attribution." }, { status: 400 });
    if (
      (value !== null && (!Number.isFinite(value) || Math.abs(value) > 1e12)) ||
      !/^[A-Z]{3}$/.test(currency)
    )
      return Response.json({ error: "Invalid value or currency." }, { status: 400 });
    const inserted =
      await db`INSERT INTO smartlink_conversions(goal_id,link_id,click_id,value,currency,idempotency_key)
      SELECT ${goalId}::uuid,${linkId}::uuid,${clickId}::uuid,${value},${currency},${idempotencyKey}
      WHERE EXISTS(SELECT 1 FROM smartlinks WHERE id=${linkId}::uuid AND status='active')
        AND (${clickId}::uuid IS NULL OR EXISTS(
          SELECT 1 FROM smartlink_clicks WHERE id=${clickId}::uuid AND smartlink_id=${linkId}::uuid
        ))
      ON CONFLICT(goal_id,idempotency_key) DO NOTHING RETURNING id`;
    return Response.json(
      { accepted: inserted.length === 1, deduplicated: inserted.length === 0 },
      { status: inserted.length ? 201 : 200 },
    );
  } catch (error) {
    logApiError("conversion.postback", error);
    return Response.json({ error: "Postback unavailable." }, { status: 503 });
  }
}
