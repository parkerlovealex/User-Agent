import "server-only";
import { randomBytes } from "node:crypto";
import { getDatabase } from "./database";
import { destinationUrl } from "./validation";
import { hashLinkPassword } from "./link-password";

export type LifecycleInput = {
  expiresAt: string | null;
  expiresTimezone: string;
  expirationMessage: string;
  expiredDestination: string | null;
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  scheduledTimezone: string;
  maxVisits: number | null;
  maxCompletedVisits: number | null;
  usageLimitDestination: string | null;
  usageLimitMessage: string;
  password: string | null | undefined;
  singleUse: boolean;
  isFavorite: boolean;
  isPinned: boolean;
  folderName: string | null;
  tags: string[];
  privateNotes: string;
};

export type BulkLifecycleChanges = Partial<
  Pick<
    LifecycleInput,
    | "expiresAt"
    | "expiresTimezone"
    | "maxVisits"
    | "maxCompletedVisits"
    | "singleUse"
    | "isFavorite"
    | "isPinned"
    | "folderName"
    | "tags"
  >
> & { status?: "active" | "inactive" };

function cleanTags(tags: string[]) {
  return [
    ...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean)),
  ].slice(0, 20);
}

export async function updateLinkLifecycle(
  id: string,
  input: LifecycleInput,
  actorEmail: string,
) {
  const passwordHash =
    input.password === undefined
      ? undefined
      : input.password === null
        ? null
        : await hashLinkPassword(input.password);
  const folderName = input.folderName?.trim() || null;
  const tags = cleanTags(input.tags);
  const sql = getDatabase();
  const results = await sql.transaction(
    [
      sql.query(
        `SELECT id FROM smartlinks WHERE id=$1::uuid AND deleted_at IS NULL FOR UPDATE`,
        [id],
      ),
      sql.query(
        `INSERT INTO smartlink_folders(name,created_by)
       SELECT $1::varchar,$2::text
       WHERE $1::varchar IS NOT NULL
         AND EXISTS (SELECT 1 FROM smartlinks WHERE id=$3::uuid AND deleted_at IS NULL)
       ON CONFLICT (parent_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING id`,
        [folderName, actorEmail, id],
      ),
      sql.query(
        `UPDATE smartlinks SET
         expires_at=$2::timestamptz,
         expires_timezone=$3::varchar(80),
         expiration_message=$4::varchar(500),
         expired_destination=$5::text,
         scheduled_start_at=$6::timestamptz,
         scheduled_end_at=$7::timestamptz,
         scheduled_timezone=$8::varchar(80),
         expired_at=CASE WHEN expires_at IS DISTINCT FROM $2::timestamptz OR scheduled_end_at IS DISTINCT FROM $7::timestamptz THEN NULL ELSE expired_at END,
         max_visits=$9::bigint,
         max_completed_visits=$10::bigint,
         usage_limit_destination=$11::text,
         usage_limit_message=$12::varchar(500),
         password_hash=CASE WHEN $13::boolean THEN $14::text ELSE password_hash END,
         password_failed_count=0,
         password_locked_until=NULL,
         single_use=$15::boolean,
         is_favorite=$16::boolean,
         is_pinned=$17::boolean,
         folder_id=CASE WHEN $18::varchar IS NULL THEN NULL ELSE (SELECT id FROM smartlink_folders WHERE parent_id IS NULL AND name=$18::varchar) END,
         private_notes=$19::text,
         link_revision=link_revision+1,
         updated_at=now()
       WHERE id=$1::uuid AND deleted_at IS NULL RETURNING id`,
        [
          id,
          input.expiresAt,
          input.expiresTimezone,
          input.expirationMessage,
          input.expiredDestination,
          input.scheduledStartAt,
          input.scheduledEndAt,
          input.scheduledTimezone,
          input.maxVisits,
          input.maxCompletedVisits,
          input.usageLimitDestination,
          input.usageLimitMessage,
          passwordHash !== undefined,
          passwordHash ?? null,
          input.singleUse,
          input.isFavorite,
          input.isPinned,
          folderName,
          input.privateNotes,
        ],
      ),
      sql.query(`DELETE FROM smartlink_tag_assignments WHERE smartlink_id=$1::uuid`, [
        id,
      ]),
      sql.query(
        `INSERT INTO smartlink_tags(name)
       SELECT value FROM jsonb_array_elements_text($1::jsonb) AS value
       WHERE EXISTS (SELECT 1 FROM smartlinks WHERE id=$2::uuid AND deleted_at IS NULL)
       ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id`,
        [JSON.stringify(tags), id],
      ),
      sql.query(
        `INSERT INTO smartlink_tag_assignments(smartlink_id,tag_id)
       SELECT $1::uuid,id FROM smartlink_tags WHERE name=ANY($2::text[])
         AND EXISTS (SELECT 1 FROM smartlinks WHERE id=$1::uuid AND deleted_at IS NULL)
       ON CONFLICT DO NOTHING RETURNING smartlink_id`,
        [id, tags],
      ),
      sql.query(
        `INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
       SELECT id,$2::text,CASE WHEN $3::boolean THEN 'scheduled' ELSE 'updated' END,
         jsonb_build_object('lifecycle',true,'tags',$4::jsonb) FROM smartlinks
       WHERE id=$1::uuid AND deleted_at IS NULL RETURNING id`,
        [
          id,
          actorEmail,
          Boolean(input.scheduledStartAt || input.scheduledEndAt),
          JSON.stringify(tags),
        ],
      ),
      ...(passwordHash !== undefined
        ? [
            sql.query(
              `INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
       SELECT id,$2::text,'password_changed',jsonb_build_object('password_enabled',$3::boolean)
       FROM smartlinks WHERE id=$1::uuid AND deleted_at IS NULL RETURNING id`,
              [id, actorEmail, passwordHash !== null],
            ),
          ]
        : []),
    ],
    { isolationLevel: "ReadCommitted", readOnly: false },
  );
  return (results[2] as Array<{ id: string }>).length > 0;
}

export async function listLinkRevisions(id: string) {
  return await getDatabase().query(
    `SELECT id,revision_number,previous_destination,new_destination,actor_email,reason,created_at
     FROM smartlink_destination_revisions WHERE smartlink_id=$1::uuid
     ORDER BY revision_number DESC LIMIT 100`,
    [id],
  );
}

export async function rollbackLinkDestination(
  id: string,
  revisionId: number,
  actorEmail: string,
) {
  const rows = await getDatabase().query(
    `WITH current AS MATERIALIZED (
       SELECT s.id,s.destination_url,s.revision_number,s.source
       FROM smartlinks s WHERE s.id=$1::uuid AND s.deleted_at IS NULL FOR UPDATE
     ), target AS MATERIALIZED (
       SELECT previous_destination FROM smartlink_destination_revisions
       WHERE id=$2::bigint AND smartlink_id=$1::uuid
     ), changed AS (
       UPDATE smartlinks s SET destination_url=t.previous_destination,
         fallback_url=CASE WHEN s.source='public_shortener' THEN t.previous_destination ELSE s.fallback_url END,
         app_link_app=NULL,app_link_content_type=NULL,app_link_content_id=NULL,
         revision_number=s.revision_number+1,link_revision=s.link_revision+1,updated_at=now()
       FROM current c CROSS JOIN target t WHERE s.id=c.id AND s.destination_url<>t.previous_destination
       RETURNING s.id,s.destination_url,s.revision_number
     ), history AS (
       INSERT INTO smartlink_destination_revisions(smartlink_id,revision_number,previous_destination,new_destination,actor_email,reason)
       SELECT c.id,u.revision_number,c.destination_url,u.destination_url,$3::text,'Rollback to revision '||($2::bigint)::text
       FROM current c JOIN changed u ON u.id=c.id RETURNING id
     ), audit AS (
       INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
       SELECT id,$3::text,'destination_rolled_back',jsonb_build_object('source_revision_id',$2::bigint) FROM changed RETURNING id
     ) SELECT id FROM changed`,
    [id, revisionId, actorEmail],
  );
  return rows.length > 0;
}

export async function setLinkState(
  id: string,
  action:
    | "archive"
    | "restore_archive"
    | "recycle"
    | "restore_recycle"
    | "favorite"
    | "unfavorite"
    | "pin"
    | "unpin",
  actorEmail: string,
) {
  const sql = getDatabase();
  const mapping = {
    archive: ["archived_at=now()", "archived"],
    restore_archive: ["archived_at=NULL", "restored"],
    recycle: ["deleted_at=now()", "recycled"],
    restore_recycle: ["deleted_at=NULL", "restored"],
    favorite: ["is_favorite=true", "favorited"],
    unfavorite: ["is_favorite=false", "unfavorited"],
    pin: ["is_pinned=true", "pinned"],
    unpin: ["is_pinned=false", "unpinned"],
  } as const;
  const [setClause, event] = mapping[action];
  const rows = await sql.query(
    `WITH changed AS (
       UPDATE smartlinks SET ${setClause},link_revision=link_revision+1,updated_at=now()
       WHERE id=$1::uuid AND CASE WHEN $2::text='restore_archive' THEN archived_at IS NOT NULL WHEN $2::text='restore_recycle' THEN deleted_at IS NOT NULL ELSE deleted_at IS NULL END
       RETURNING id
     ), audit AS (
       INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action)
       SELECT id,$3::text,$4::varchar(64) FROM changed RETURNING id
     ) SELECT id FROM changed`,
    [id, action, actorEmail, event],
  );
  return rows.length > 0;
}

export async function permanentlyDeleteLink(id: string, actorEmail: string) {
  const rows = await getDatabase().query(
    `WITH removed AS (
       DELETE FROM smartlinks WHERE id=$1::uuid AND deleted_at IS NOT NULL RETURNING id
     ), audit AS (
       INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
       SELECT NULL,$2::text,'permanently_deleted',jsonb_build_object('deleted_smartlink_id',id,'permanent',true) FROM removed RETURNING id
     ) SELECT id FROM removed`,
    [id, actorEmail],
  );
  return rows.length > 0;
}

export async function duplicateLink(id: string, actorEmail: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = randomBytes(12).toString("base64url");
    const rows = await getDatabase().query(
      `WITH source AS MATERIALIZED (
         SELECT * FROM smartlinks WHERE id=$1::uuid AND deleted_at IS NULL
       ), created AS (
         INSERT INTO smartlinks(
           name,slug,destination_url,fallback_url,status,source,expires_at,expiration_message,expired_destination,
           scheduled_start_at,scheduled_end_at,max_visits,max_completed_visits,expires_timezone,scheduled_timezone,
           usage_limit_destination,usage_limit_message,password_hash,single_use,is_favorite,is_pinned,folder_id,private_notes
         )
         SELECT left(name||' copy',120),$2::varchar(32),destination_url,fallback_url,'inactive','admin_created',expires_at,
           expiration_message,expired_destination,scheduled_start_at,scheduled_end_at,max_visits,max_completed_visits,
           expires_timezone,scheduled_timezone,usage_limit_destination,usage_limit_message,password_hash,false,false,false,
           folder_id,private_notes FROM source
         ON CONFLICT DO NOTHING RETURNING id
       ), qr_design AS (
         INSERT INTO smartlink_qr_designs(smartlink_id)
         SELECT id FROM created ON CONFLICT(smartlink_id) DO NOTHING
         RETURNING smartlink_id
       ), qr_created AS (
         INSERT INTO smartlink_qr_events(smartlink_id,event_type)
         SELECT smartlink_id,'created' FROM qr_design RETURNING id
       ), tags AS (
         INSERT INTO smartlink_tag_assignments(smartlink_id,tag_id)
         SELECT c.id,a.tag_id FROM created c CROSS JOIN source s
         JOIN smartlink_tag_assignments a ON a.smartlink_id=s.id ON CONFLICT DO NOTHING RETURNING smartlink_id
       ), audit AS (
         INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action)
         SELECT id,$3::text,'duplicated' FROM created RETURNING id
       ) SELECT id FROM created`,
      [id, slug, actorEmail],
    );
    if (rows.length) return { id: rows[0].id as string, slug };
  }
  return null;
}

export async function bulkEditLinks(
  ids: string[],
  changes: BulkLifecycleChanges,
  actorEmail: string,
) {
  const tags = changes.tags === undefined ? undefined : cleanTags(changes.tags);
  const folderName =
    changes.folderName === undefined ? undefined : changes.folderName?.trim() || null;
  const sql = getDatabase();
  const results = await sql.transaction(
    [
      sql.query(
        `INSERT INTO smartlink_folders(name,created_by)
       SELECT $1::varchar,$2::text
       WHERE $1::varchar IS NOT NULL
         AND EXISTS (SELECT 1 FROM smartlinks WHERE id=ANY($3::uuid[]) AND deleted_at IS NULL)
       ON CONFLICT (parent_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING id`,
        [folderName ?? null, actorEmail, ids],
      ),
      sql.query(
        `UPDATE smartlinks SET
         status=coalesce($2::text,status),
         expires_at=CASE WHEN $3::boolean THEN $4::timestamptz ELSE expires_at END,
         expires_timezone=coalesce($5::text,expires_timezone),
         expired_at=CASE WHEN $3::boolean THEN NULL ELSE expired_at END,
         max_visits=CASE WHEN $6::boolean THEN $7::bigint ELSE max_visits END,
         max_completed_visits=CASE WHEN $8::boolean THEN $9::bigint ELSE max_completed_visits END,
         single_use=coalesce($10::boolean,single_use),
         is_favorite=coalesce($11::boolean,is_favorite),
         is_pinned=coalesce($12::boolean,is_pinned),
         folder_id=CASE WHEN $13::boolean THEN (SELECT id FROM smartlink_folders WHERE parent_id IS NULL AND name=$14::varchar) ELSE folder_id END,
         link_revision=link_revision+1,updated_at=now()
       WHERE id=ANY($1::uuid[]) AND deleted_at IS NULL RETURNING id`,
        [
          ids,
          changes.status ?? null,
          changes.expiresAt !== undefined,
          changes.expiresAt ?? null,
          changes.expiresTimezone ?? null,
          changes.maxVisits !== undefined,
          changes.maxVisits ?? null,
          changes.maxCompletedVisits !== undefined,
          changes.maxCompletedVisits ?? null,
          changes.singleUse ?? null,
          changes.isFavorite ?? null,
          changes.isPinned ?? null,
          changes.folderName !== undefined,
          folderName ?? null,
        ],
      ),
      ...(tags !== undefined
        ? [
            sql.query(
              `DELETE FROM smartlink_tag_assignments a WHERE a.smartlink_id=ANY($1::uuid[]) AND EXISTS (SELECT 1 FROM smartlinks s WHERE s.id=a.smartlink_id AND s.deleted_at IS NULL)`,
              [ids],
            ),
            sql.query(
              `INSERT INTO smartlink_tags(name)
         SELECT value FROM jsonb_array_elements_text($1::jsonb) AS value
         WHERE EXISTS (SELECT 1 FROM smartlinks WHERE id=ANY($2::uuid[]) AND deleted_at IS NULL)
         ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id`,
              [JSON.stringify(tags), ids],
            ),
            sql.query(
              `INSERT INTO smartlink_tag_assignments(smartlink_id,tag_id)
         SELECT s.id,t.id FROM smartlinks s CROSS JOIN smartlink_tags t
         WHERE s.id=ANY($1::uuid[]) AND s.deleted_at IS NULL AND t.name=ANY($2::text[])
         ON CONFLICT DO NOTHING RETURNING smartlink_id`,
              [ids, tags],
            ),
          ]
        : []),
      sql.query(
        `INSERT INTO smartlink_lifecycle_events(smartlink_id,actor_email,action,detail)
       SELECT id,$2::text,'bulk_updated',jsonb_build_object('fields',$3::jsonb) FROM smartlinks
       WHERE id=ANY($1::uuid[]) AND deleted_at IS NULL RETURNING id`,
        [ids, actorEmail, JSON.stringify(Object.keys(changes))],
      ),
    ],
    { isolationLevel: "ReadCommitted", readOnly: false },
  );
  return (results[1] as Array<{ id: string }>).length;
}

export async function listFolders() {
  return await getDatabase().query(
    `SELECT id,name FROM smartlink_folders ORDER BY name,id`,
  );
}
export async function listTags() {
  return await getDatabase().query(
    `SELECT id,name,color_token FROM smartlink_tags ORDER BY name,id`,
  );
}

export function normalizeLifecycleDestination(
  value: unknown,
): string | null | undefined {
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  return destinationUrl(value) ?? undefined;
}

export async function listLinkLifecycleEvents(id: string) {
  return await getDatabase().query(
    `SELECT id,action,detail,actor_email,created_at FROM smartlink_lifecycle_events
     WHERE smartlink_id=$1::uuid ORDER BY created_at DESC LIMIT 30`,
    [id],
  );
}
