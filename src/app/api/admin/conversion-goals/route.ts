import { randomBytes, createHash } from "node:crypto";
import { adminRead, adminWrite, issue, jsonInput } from "@/lib/http";
import { getDatabase } from "@/lib/database";
export async function GET(request: Request) {
  const auth = await adminRead(request);
  if (auth instanceof Response) return auth;
  const rows =
    await getDatabase()`SELECT g.id,g.name,g.link_id,g.currency,g.enabled,g.created_at,count(c.id)::int AS conversions
 FROM conversion_goals g LEFT JOIN smartlink_conversions c ON c.goal_id=g.id
 GROUP BY g.id ORDER BY g.created_at DESC`;
  return Response.json(rows);
}
export async function POST(request: Request) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const body = await jsonInput(request, 4000);
  if (body instanceof Response) return body;
  if (!body.value || typeof body.value !== "object" || Array.isArray(body.value))
    return issue("Invalid goal payload.", 400);
  const value = body.value as Record<string, unknown>;
  const name = String(value.name ?? "").trim(),
    linkId = value.linkId ? String(value.linkId) : null;
  const currency = String(value.currency ?? "USD").toUpperCase();
  if (
    !name ||
    name.length > 100 ||
    !/^[A-Z]{3}$/.test(currency) ||
    (linkId && !/^[0-9a-f-]{36}$/i.test(linkId))
  )
    return issue("Enter a goal name and valid currency/link.", 400);
  const secret = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(secret).digest("hex");
  const rows =
    await getDatabase()`INSERT INTO conversion_goals(name,link_id,currency,secret_hash)
 VALUES(${name},${linkId}::uuid,${currency},${hash}) RETURNING id,name,link_id,currency,enabled,created_at`;
  return Response.json({ ...rows[0], postbackSecret: secret }, { status: 201 });
}
