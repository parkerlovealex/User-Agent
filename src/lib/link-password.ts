import "server-only";
import {
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { requiredSecret } from "./request-security";

const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;
function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, 64, SCRYPT_OPTIONS, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}
export const LINK_PASSWORD_COOKIE = "smartlink_password_gate";
const GATE_LIFETIME_SECONDS = 15 * 60;

export async function hashLinkPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derivePasswordKey(password, salt);
  return `scrypt$16384$8$1$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyLinkPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  const parts = encoded.split("$");
  if (
    parts.length !== 6 ||
    parts[0] !== "scrypt" ||
    parts[1] !== "16384" ||
    parts[2] !== "8" ||
    parts[3] !== "1"
  )
    return false;
  try {
    const salt = Buffer.from(parts[4], "base64url");
    const expected = Buffer.from(parts[5], "base64url");
    if (salt.length !== 16 || expected.length !== 64) return false;
    const actual = await derivePasswordKey(password, salt);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function gateMac(payload: string) {
  return createHmac("sha256", requiredSecret("SESSION_SECRET"))
    .update("smartlink-password-gate-v1\0")
    .update(payload)
    .digest("base64url");
}

export function createPasswordGateToken(linkId: string, revision: number) {
  const expires = Math.floor(Date.now() / 1000) + GATE_LIFETIME_SECONDS;
  const payload = `${linkId}.${revision}.${expires}`;
  return `${payload}.${gateMac(payload)}`;
}

export function verifyPasswordGateToken(
  token: string | undefined,
  linkId: string,
  revision: number,
) {
  if (!token || token.length > 512) return false;
  const parts = token.split(".");
  if (
    parts.length !== 4 ||
    parts[0] !== linkId ||
    parts[1] !== String(revision) ||
    !/^\d{10}$/.test(parts[2])
  )
    return false;
  const expires = Number(parts[2]);
  if (!Number.isSafeInteger(expires) || expires <= Math.floor(Date.now() / 1000))
    return false;
  const payload = parts.slice(0, 3).join(".");
  const expected = Buffer.from(gateMac(payload));
  const supplied = Buffer.from(parts[3]);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

export const linkPasswordGateMaxAge = GATE_LIFETIME_SECONDS;
