import "server-only";
import { cookies } from "next/headers";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getDatabase } from "./database";
import { shouldUseSecureCookies } from "./request-security";

export const ADMIN_COOKIE_NAME = "ua_admin_session";
export const ADMIN_SESSION_MAX_AGE = 7 * 24 * 60 * 60;

export type AdminSession = {
  email: string;
  expiresAt: string;
};

type AdminSessionRow = { actor_email: string; expires_at: string | Date };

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

export async function createAdminSession(): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_MAX_AGE * 1000);
  await getDatabase()`
    INSERT INTO admin_sessions (token_hash, actor_email, expires_at)
    VALUES (
      ${hashAdminToken(token)},
      ${process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? ""},
      ${expiresAt.toISOString()}::timestamptz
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
      WHERE token_hash = ${hashAdminToken(token)} AND expires_at > NOW()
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
    return { email: row.actor_email, expiresAt: expiry };
  } catch {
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
    DELETE FROM admin_sessions WHERE token_hash = ${hashAdminToken(token)}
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

export async function revokeOtherSessions(request: Request, email: string) {
  const token = readAdminCookie(request);
  if (!token) throw new Error("Missing session.");
  await getDatabase()`DELETE FROM admin_sessions WHERE actor_email=${email} AND token_hash<>${hashAdminToken(token)}`;
}
