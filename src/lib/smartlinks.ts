import "server-only";
import { randomBytes } from "node:crypto";
import { getDatabase } from "./database";
import { destinationUrl, isObject, onlyKeys } from "./validation";
export type Smartlink = {
  id: string;
  name: string;
  slug: string;
  destination_url: string;
  fallback_url: string;
  status: "active" | "inactive";
  link_revision: number;
  created_at: Date;
  updated_at: Date;
};
export type Settings = {
  notice_extra: string;
  retention_days: number;
  collection_enabled: boolean;
  revision: number;
};
export type ManagedLink = Smartlink & {
  records: number;
  week: number;
  latest: Date | null;
  consented: number;
  declined: number;
  devices: number;
  duplicates: number;
  scored: number;
  fingerprinted: number;
  mean_trust: number | null;
};
const validSlug = (s: unknown): s is string =>
  typeof s === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(s);
export function linkInput(value: unknown, creating = false) {
  if (
    !isObject(value) ||
    !onlyKeys(value, [
      "name",
      "destination_url",
      "fallback_url",
      "status",
      ...(creating ? ["slug"] : []),
    ])
  )
    return null;
  const url = destinationUrl(value.destination_url);
  const fallback =
    value.fallback_url === undefined ? undefined : destinationUrl(value.fallback_url);
  if (value.slug !== undefined && !validSlug(value.slug)) return null;
  if (
    typeof value.name !== "string" ||
    !value.name.trim() ||
    value.name.length > 120 ||
    /[\p{Cc}\p{Cs}]/u.test(value.name) ||
    !url ||
    fallback === null ||
    (value.status !== "active" && value.status !== "inactive")
  )
    return null;
  return {
    name: value.name.trim(),
    url,
    fallback,
    slug: typeof value.slug === "string" ? value.slug : undefined,
    status: value.status,
  };
}
export function settingsInput(value: unknown) {
  if (
    !isObject(value) ||
    !onlyKeys(value, ["notice_extra", "retention_days", "collection_enabled"])
  )
    return null;
  if (
    typeof value.notice_extra !== "string" ||
    value.notice_extra.length > 400 ||
    /[\p{Cs}\u0000]/u.test(value.notice_extra) ||
    typeof value.retention_days !== "number" ||
    !Number.isInteger(value.retention_days) ||
    value.retention_days < 1 ||
    value.retention_days > 365 ||
    typeof value.collection_enabled !== "boolean"
  )
    return null;
  return {
    notice_extra: value.notice_extra.trim(),
    retention_days: value.retention_days,
    collection_enabled: value.collection_enabled,
  };
}
type LinkInput = NonNullable<ReturnType<typeof linkInput>>;
export async function createLink(v: LinkInput) {
  const sql = getDatabase();
  for (let attempt = 0; attempt < 3; attempt++) {
    const rows =
      await sql`INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status) VALUES (${v.name},${v.slug ?? randomBytes(12).toString("base64url")},${v.url},${v.fallback ?? v.url},${v.status}) ON CONFLICT (slug) DO NOTHING RETURNING id,slug`;
    if (rows.length) return rows[0] as { id: string; slug: string };
    if (v.slug) return null;
  }
  throw new Error("Could not allocate a unique link.");
}
export async function updateLink(id: string, v: LinkInput) {
  return (
    (
      await getDatabase()`UPDATE smartlinks SET name=${v.name}, destination_url=${v.url},fallback_url=coalesce(${v.fallback ?? null},fallback_url),status=${v.status},link_revision=link_revision+1,updated_at=now() WHERE id=${id}::uuid RETURNING id`
    ).length > 0
  );
}
export async function deleteLink(id: string) {
  return (
    (await getDatabase()`DELETE FROM smartlinks WHERE id=${id}::uuid RETURNING id`)
      .length > 0
  );
}
export async function linkOptions() {
  return (await getDatabase()`SELECT id,name FROM smartlinks ORDER BY name,id`) as Pick<
    Smartlink,
    "id" | "name"
  >[];
}

export async function listLinks() {
  return (await getDatabase()`SELECT s.*, count(c.id)::int AS records,
    count(c.id) FILTER(WHERE c.clicked_at >= now()-interval '7 days')::int AS week,
    count(c.id) FILTER (WHERE c.consent_status='accepted')::int AS consented,
    count(c.id) FILTER (WHERE c.consent_status='declined')::int AS declined,
    count(DISTINCT c.fingerprint_hash)::int AS devices, count(c.fingerprint_hash)::int AS fingerprinted,
    count(c.id) FILTER (WHERE c.duplicate_device)::int AS duplicates,
    count(c.trust_score)::int AS scored, round(avg(c.trust_score),1)::float8 AS mean_trust,
    max(c.clicked_at) AS latest FROM smartlinks s LEFT JOIN smartlink_clicks c ON c.smartlink_id=s.id AND c.expires_at>now()
    GROUP BY s.id ORDER BY s.created_at DESC,s.id`) as ManagedLink[];
}
export async function activeLink(slug: string) {
  if (!validSlug(slug)) return null;
  const rows =
    await getDatabase()`SELECT s.id,s.link_revision,s.destination_url,s.fallback_url,c.notice_extra,c.retention_days,c.collection_enabled,c.revision
    FROM smartlinks s LEFT JOIN smartlink_settings c ON c.singleton WHERE s.slug=${slug} AND s.status='active'`;
  const row = rows[0] as
    | (Pick<Smartlink, "id" | "link_revision" | "destination_url" | "fallback_url"> &
        Settings)
    | undefined;
  const destination = row && destinationUrl(row.destination_url);
  const fallback = row && destinationUrl(row.fallback_url ?? row.destination_url);
  return row && destination && fallback
    ? { ...row, destination_url: destination, fallback_url: fallback }
    : null;
}
export async function getSettings() {
  const rows =
    await getDatabase()`SELECT notice_extra,retention_days,collection_enabled,revision FROM smartlink_settings WHERE singleton`;
  if (!rows[0]) throw new Error("Missing collection settings.");
  return rows[0] as Settings;
}
export async function updateSettings(
  data: NonNullable<ReturnType<typeof settingsInput>>,
) {
  const sql = getDatabase();
  await sql.transaction([
    sql`UPDATE smartlink_settings SET notice_extra=${data.notice_extra},retention_days=${data.retention_days},collection_enabled=${data.collection_enabled},revision=revision+1 WHERE singleton`,
    sql`UPDATE smartlink_security_counts SET expires_at=least(expires_at, (bucket_day::timestamp AT TIME ZONE 'UTC') + make_interval(days=>${data.retention_days}::int))`,
    sql`UPDATE smartlink_clicks SET expires_at=clicked_at + make_interval(days=>${data.retention_days}::int) WHERE expires_at>clicked_at + make_interval(days=>${data.retention_days}::int)`,
  ]);
}
