import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { hashRateLimitKey, requiredSecret } from "./request-security";
import { getDatabase } from "./database";

const TOKEN_TTL_MS = 10 * 60 * 1000;

function signature(linkId: string, linkRevision: number, expiresAt: number) {
  const payload = `external-open-v1\0${linkId}\0${linkRevision}\0${expiresAt}`;
  return createHmac("sha256", requiredSecret("SESSION_SECRET"))
    .update(payload)
    .digest("base64url");
}

export function issueExternalOpenToken(linkId: string, linkRevision: number): string {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  return `${expiresAt}.${signature(linkId, linkRevision, expiresAt)}`;
}

export function verifyExternalOpenToken(
  token: unknown,
  linkId: string,
  linkRevision: number,
): boolean {
  if (typeof token !== "string" || token.length > 160) return false;
  const match = /^([0-9]{13})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return false;
  const expiresAt = Number(match[1]);
  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= Date.now() ||
    expiresAt > Date.now() + TOKEN_TTL_MS + 30_000
  )
    return false;
  const expected = Buffer.from(signature(linkId, linkRevision, expiresAt));
  const supplied = Buffer.from(match[2]);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

export async function consumeExternalOpenToken(
  token: unknown,
  linkId: string,
  linkRevision: number,
): Promise<boolean> {
  if (
    typeof token !== "string" ||
    !verifyExternalOpenToken(token, linkId, linkRevision)
  )
    return false;
  const expiresAt = Number(token.slice(0, token.indexOf(".")));
  const key = hashRateLimitKey(`smartlink-external-open:${token}`);
  const rows = await getDatabase().query(
    `INSERT INTO rate_limit_buckets(bucket_key_hash,window_start,request_count,expires_at)
     VALUES($1::char(64),'epoch',1,$2::timestamptz)
     ON CONFLICT DO NOTHING
     RETURNING 1`,
    [key, new Date(expiresAt).toISOString()],
  );
  return rows.length === 1;
}
