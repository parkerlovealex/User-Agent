import "server-only";
import { cookies } from "next/headers";
import { isIP } from "node:net";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getDatabase } from "./database";
import { getClientIp, shouldUseSecureCookies } from "./request-security";
import { logApiError } from "./diagnostics";

export const ADMIN_COOKIE_NAME = "ua_admin_session";
export const ADMIN_SESSION_MAX_AGE = 7 * 24 * 60 * 60;

export type AdminSession = {
  email: string;
  expiresAt: string;
};

type AdminSessionRow = { actor_email: string; expires_at: string | Date };
type AdminSessionListRow = {
  token_hash: string;
  created_at: Date | string;
  expires_at: Date | string;
  last_activity_at: Date | string;
  user_agent_summary: string | null;
  ip_hash: string | null;
};

function requiredAdminSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET must contain at least 32 characters.");
  }
  return secret;
}

export function isAdminConfigurationReady(): boolean {
  return Boolean(
    process.env.ADMIN_EMAIL?.trim() &&
    (process.env.ADMIN_PASSWORD?.length ?? 0) >= 16 &&
    (process.env.ADMIN_PASSWORD?.length ?? 0) <= 256 &&
    (process.env.ADMIN_SESSION_SECRET?.length ?? 0) >= 32,
  );
}

function constantTimeTextEqual(left: string, right: string): boolean {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

export function verifyAdminCredentials(email: string, password: string): boolean {
  const expectedEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? "";
  const expectedPassword = process.env.ADMIN_PASSWORD ?? "";
  if (!isAdminConfigurationReady()) return false;
  const emailMatches = constantTimeTextEqual(email.trim().toLowerCase(), expectedEmail);
  const passwordMatches = constantTimeTextEqual(password, expectedPassword);
  return emailMatches && passwordMatches;
}

function hashAdminToken(token: string): string {
  return createHmac("sha256", requiredAdminSecret()).update(token).digest("hex");
}

export async function createAdminSession(request?: Request): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_MAX_AGE * 1000);
  const userAgent = request?.headers.get("user-agent")?.slice(0, 300) ?? null;
  const forwardedIp = request ? getClientIp(request.headers) : null;
  const ipHash =
    forwardedIp && isIP(forwardedIp)
      ? createHmac("sha256", requiredAdminSecret()).update(forwardedIp).digest("hex")
      : null;
  await getDatabase()`
    INSERT INTO admin_sessions (token_hash, actor_email, expires_at, user_agent_summary, ip_hash, last_activity_at)
    VALUES (
      ${hashAdminToken(token)}::char(64),
      ${process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? ""}::text,
      ${expiresAt.toISOString()}::timestamptz,
      ${userAgent}::varchar(300),
      ${ipHash}::char(64),
      now()
    )
  `;
  return token;
}

function readAdminCookie(request: Request): string | undefined {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ADMIN_COOKIE_NAME}=`));
  const token = cookie?.slice(ADMIN_COOKIE_NAME.length + 1);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}

async function lookupAdminSession(token: string): Promise<AdminSession | null> {
  try {
    const rows = (await getDatabase()`
      SELECT actor_email, expires_at
      FROM admin_sessions
      WHERE token_hash = ${hashAdminToken(token)}::char(64) AND expires_at > NOW() AND revoked_at IS NULL
      LIMIT 1
    `) as AdminSessionRow[];
    const row = rows[0];
    if (
      !row ||
      !isAdminConfigurationReady() ||
      row.actor_email !== process.env.ADMIN_EMAIL?.trim().toLowerCase()
    )
      return null;
    const expiry =
      row.expires_at instanceof Date
        ? row.expires_at.toISOString()
        : new Date(row.expires_at).toISOString();
    await getDatabase()`UPDATE admin_sessions SET last_activity_at=now()
      WHERE token_hash=${hashAdminToken(token)}::char(64)
        AND last_activity_at < now()-interval '5 minutes'`;
    return { email: row.actor_email, expiresAt: expiry };
  } catch (error) {
    logApiError("admin.session.lookup", error);
    return null;
  }
}

export async function getAdminSessionFromRequest(
  request: Request,
): Promise<AdminSession | null> {
  const token = readAdminCookie(request);
  return token ? lookupAdminSession(token) : null;
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return lookupAdminSession(token);
}

export async function revokeAdminSessionToken(token: string): Promise<void> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  await getDatabase()`
    UPDATE admin_sessions SET revoked_at=coalesce(revoked_at,now())
    WHERE token_hash = ${hashAdminToken(token)}::char(64)
  `;
}

export async function revokeAdminSession(request: Request): Promise<void> {
  const token = readAdminCookie(request);
  if (token) await revokeAdminSessionToken(token);
}

export function adminCookieOptions(request: Request) {
  return {
    httpOnly: true,
    secure: shouldUseSecureCookies(request),
    sameSite: "strict" as const,
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE,
  };
}

function sessionReference(tokenHash: string): string {
  return createHmac("sha256", requiredAdminSecret())
    .update("admin-session-reference-v1\\0")
    .update(tokenHash)
    .digest("base64url");
}

export async function listAdminSessions(request: Request, email: string) {
  const currentToken = readAdminCookie(request);
  const currentHash = currentToken ? hashAdminToken(currentToken) : "";
  const rows = (await getDatabase()`
    SELECT token_hash,created_at,expires_at,last_activity_at,user_agent_summary,ip_hash
    FROM admin_sessions
    WHERE actor_email=${email.toLowerCase()}::text AND expires_at>now()
      AND revoked_at IS NULL
    ORDER BY last_activity_at DESC
    LIMIT 50
  `) as AdminSessionListRow[];
  return rows.map((row) => ({
    id: sessionReference(row.token_hash),
    createdAt: new Date(row.created_at).toISOString(),
    expiresAt: new Date(row.expires_at).toISOString(),
    lastActivityAt: new Date(row.last_activity_at).toISOString(),
    userAgent: row.user_agent_summary,
    isCurrent: Boolean(
      currentHash &&
      timingSafeEqual(Buffer.from(currentHash), Buffer.from(row.token_hash)),
    ),
  }));
}

export async function revokeSessionReference(
  reference: string,
  email: string,
): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(reference)) return false;
  const rows = (await getDatabase()`
    SELECT token_hash FROM admin_sessions WHERE actor_email=${email.toLowerCase()}::text AND expires_at>now()
  `) as Array<{ token_hash: string }>;
  const match = rows.find((row) => sessionReference(row.token_hash) === reference);
  if (!match) return false;
  const revoked = await getDatabase()`
    UPDATE admin_sessions SET revoked_at=coalesce(revoked_at,now())
    WHERE actor_email=${email.toLowerCase()}::text AND token_hash=${match.token_hash}::char(64) AND revoked_at IS NULL
    RETURNING token_hash
  `;
  return revoked.length > 0;
}

export async function revokeAllAdminSessions(email: string): Promise<number> {
  const rows = await getDatabase()`
    UPDATE admin_sessions SET revoked_at=coalesce(revoked_at,now())
    WHERE actor_email=${email.toLowerCase()}::text AND revoked_at IS NULL RETURNING token_hash
  `;
  return rows.length;
}

export async function revokeOtherSessions(request: Request, email: string) {
  const token = readAdminCookie(request);
  if (!token) throw new Error("Missing session.");
  await getDatabase()`UPDATE admin_sessions SET revoked_at=coalesce(revoked_at,now())
    WHERE actor_email=${email}::text AND token_hash<>${hashAdminToken(token)}::char(64) AND revoked_at IS NULL`;
}
