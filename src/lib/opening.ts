import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { requiredSecret } from "./request-security";
import { collectionNotice } from "./notice";
import { isUuid } from "./validation";

type Stage = "opening" | "accepted";
export type Opening = {
  link: string;
  reference: string;
  revision: number;
  linkRevision: number;
  issued: number;
  referrer: string | null;
};
export const tokenLifetime = { opening: 15 * 60_000, accepted: 90_000 } as const;

function safeReferrer(value: string | null | undefined): string | null {
  if (!value || value.length > 2048) return null;
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      !parsed.username &&
      !parsed.password
      ? value
      : null;
  } catch {
    return null;
  }
}

function seal(stage: Stage, data: Opening) {
  const encodedReferrer = data.referrer
    ? Buffer.from(data.referrer, "utf8").toString("base64url")
    : "-";
  const payload = [
    stage,
    data.link,
    data.reference,
    data.revision,
    data.issued,
    data.linkRevision,
    encodedReferrer,
  ].join(".");
  const mac = createHmac("sha256", requiredSecret("SESSION_SECRET"))
    .update(collectionNotice(1, ""))
    .update("\0")
    .update(payload)
    .digest("base64url");
  return `${payload}.${mac}`;
}

export function newOpening(
  link: string,
  revision: number,
  linkRevision: number,
  referrer?: string | null,
) {
  return seal("opening", {
    link,
    reference: randomUUID(),
    revision,
    linkRevision,
    issued: Date.now(),
    referrer: safeReferrer(referrer),
  });
}

export function acceptOpening(data: Opening) {
  return seal("accepted", { ...data, issued: Date.now() });
}

function authentic(token: unknown, stage: Stage): Opening | null {
  if (typeof token !== "string" || token.length > 4096) return null;
  const [purpose, link, reference, rev, time, linkRev, encodedReferrer, mac, ...extra] =
    token.split(".");
  if (
    purpose !== stage ||
    extra.length ||
    !isUuid(link) ||
    !isUuid(reference) ||
    !/^[1-9]\d{0,9}$/.test(rev) ||
    Number(rev) > 2_147_483_647 ||
    !/^[1-9]\d{0,9}$/.test(linkRev) ||
    Number(linkRev) > 2_147_483_647 ||
    !/^\d{13}$/.test(time) ||
    !(
      encodedReferrer === "-" || /^[A-Za-z0-9_-]{1,2731}$/.test(encodedReferrer ?? "")
    ) ||
    !/^[\w-]{43}$/.test(mac ?? "")
  )
    return null;
  let referrer: string | null = null;
  if (encodedReferrer !== "-") {
    try {
      const decoded = Buffer.from(encodedReferrer, "base64url").toString("utf8");
      if (
        Buffer.from(decoded, "utf8").toString("base64url") !== encodedReferrer ||
        safeReferrer(decoded) !== decoded
      )
        return null;
      referrer = decoded;
    } catch {
      return null;
    }
  }
  const data = {
    link,
    reference,
    revision: Number(rev),
    linkRevision: Number(linkRev),
    issued: Number(time),
    referrer,
  };
  const expected = Buffer.from(seal(stage, data));
  const supplied = Buffer.from(token);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied)
    ? data
    : null;
}

export function verifyOpening(token: unknown, stage: Stage): Opening | null {
  const data = authentic(token, stage);
  if (!data) return null;
  const age = Date.now() - data.issued;
  return age >= 0 && age < tokenLifetime[stage] ? data : null;
}

// A signed, expired form may resolve a safe navigation target, never a collection grant.
export function fallbackOpening(token: unknown) {
  return authentic(token, "opening");
}
export function fallbackLinkId(token: unknown) {
  return fallbackOpening(token)?.link ?? null;
}
