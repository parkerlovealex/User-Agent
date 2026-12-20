import { adminRead, adminWrite, issue, jsonInput } from "@/lib/http";
import { getDatabase } from "@/lib/database";
import { validateRedirectRules } from "@/lib/redirect-rules";
import { isUuid } from "@/lib/validation";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  const auth = await adminRead(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid link ID.", 400);
  const rows =
    await getDatabase()`SELECT id,position,device_type AS "deviceType",os,country,language,destination_url AS "destinationUrl",enabled FROM smartlink_redirect_rules WHERE link_id=${id}::uuid ORDER BY position`;
  return Response.json(rows);
}
export async function PUT(request: Request, { params }: Context) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!isUuid(id)) return issue("Invalid link ID.", 400);
  const body = await jsonInput(request, 24000);
  if (body instanceof Response) return body;
  if (!body.value || typeof body.value !== "object" || Array.isArray(body.value))
    return issue("Invalid rules payload.", 400);
  const rules = validateRedirectRules((body.value as Record<string, unknown>).rules);
  if (!rules) return issue("One or more redirect rules are invalid.", 400);
  const db = getDatabase();
  await db`DELETE FROM smartlink_redirect_rules WHERE link_id=${id}::uuid`;
  for (const rule of rules)
    await db`INSERT INTO smartlink_redirect_rules(link_id,position,device_type,os,country,language,destination_url)
 VALUES(${id}::uuid,${rule.position},${rule.deviceType},${rule.os},${rule.country},${rule.language},${rule.destinationUrl})`;
  return Response.json({ saved: rules.length });
}
