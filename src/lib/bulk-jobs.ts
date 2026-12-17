import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { getDatabase } from "./database";
import { publicDestinationUrl, generateAutomaticSlug } from "./shortener-rules";
import { isReservedRoute, isValidCustomAlias } from "./shortener-shared";
import { isUuid } from "./validation";
import type { ImportedUrlRow } from "./import-parsers";
import { logApiError } from "./diagnostics";
import { canonicalizeHttpsUrl, detectAppLink } from "./app-link-detection.mjs";

export class BulkJobValidationError extends Error {}
export class BulkJobConflictError extends Error {}

type JobRow = {
  id: number;
  row_number: number;
  destination_url: string | null;
  requested_slug: string | null;
  internal_description: string | null;
  source_row: { tags?: unknown };
};

export type BulkJob = {
  id: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  total_rows: number;
  processed_rows: number;
  successful_rows: number;
  failed_rows: number;
  attempt_count: number;
  error_message: string;
  created_at: Date | string;
  updated_at: Date | string;
  completed_at: Date | string | null;
  breakdown?: Array<{ result_status: string; count: number }>;
};

function stableRows(rows: ImportedUrlRow[]) {
  return rows.map((row) => ({
    row: row.row,
    destination: row.destination,
    slug: row.slug ?? null,
    description: row.description ?? null,
    tags: row.tags ?? [],
  }));
}

export async function createBulkJob(
  actor: string,
  rows: ImportedUrlRow[],
  idempotencyKey: string,
) {
  if (!rows.length || rows.length > 5_000)
    throw new BulkJobValidationError("Import must contain between 1 and 5,000 rows.");
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(idempotencyKey))
    throw new BulkJobValidationError("Invalid idempotency key.");
  const requestHash = createHash("sha256")
    .update(JSON.stringify(stableRows(rows)))
    .digest("hex");
  const payload = rows.map((row) => ({
    row_number: row.row,
    destination_url: row.destination,
    requested_slug: row.slug ?? null,
    internal_description: row.description ?? null,
    source_row: { tags: row.tags ?? [] },
  }));
  const result = await getDatabase().query(
    `WITH job AS (
       INSERT INTO smartlink_bulk_jobs(
         actor_email,job_type,status,total_rows,idempotency_key,request_hash
       ) VALUES ($1,'url_import','queued',$2,$3,$5)
       ON CONFLICT (actor_email,idempotency_key) DO UPDATE
         SET idempotency_key=EXCLUDED.idempotency_key
         WHERE smartlink_bulk_jobs.request_hash=EXCLUDED.request_hash
       RETURNING id,(xmax=0) AS created
     ), inserted_rows AS (
       INSERT INTO smartlink_bulk_job_rows(
         job_id,row_number,destination_url,requested_slug,internal_description,source_row
       )
       SELECT j.id,x.row_number,x.destination_url,x.requested_slug,x.internal_description,x.source_row
       FROM job j
       CROSS JOIN jsonb_to_recordset($4::jsonb) AS x(
         row_number integer,destination_url text,requested_slug text,
         internal_description varchar(120),source_row jsonb
       )
       WHERE j.created
       ON CONFLICT (job_id,row_number) DO NOTHING
       RETURNING id
     ), audit AS (
       INSERT INTO admin_audit_events(actor_email,action)
       SELECT $1,'bulk_import_job_created' FROM job WHERE created
       RETURNING id
     )
     SELECT id,created FROM job`,
    [actor, rows.length, idempotencyKey, JSON.stringify(payload), requestHash],
  );
  if (!result[0]?.id)
    throw new BulkJobConflictError(
      "This idempotency key was already used for a different import.",
    );
  return { id: String(result[0].id), reused: result[0].created !== true };
}

async function updateJobCounters(jobId: string) {
  await getDatabase().query(
    `UPDATE smartlink_bulk_jobs j SET
       processed_rows=(SELECT count(*)::int FROM smartlink_bulk_job_rows r
         WHERE r.job_id=j.id AND r.result_status NOT IN ('pending','processing')),
       successful_rows=(SELECT count(*)::int FROM smartlink_bulk_job_rows r
         WHERE r.job_id=j.id AND r.result_status='created'),
       failed_rows=(SELECT count(*)::int FROM smartlink_bulk_job_rows r
         WHERE r.job_id=j.id AND r.result_status IN ('invalid','alias_unavailable','failed')),
       updated_at=now()
     WHERE j.id=$1::uuid`,
    [jobId],
  );
}

async function updateRow(
  jobId: string,
  rowId: number,
  status: "created" | "duplicate" | "invalid" | "alias_unavailable" | "failed",
  message: string,
  linkId: string | null = null,
) {
  const changed = await getDatabase().query(
    `UPDATE smartlink_bulk_job_rows
     SET result_status=$3,result_message=$4,smartlink_id=$5::uuid,
         processing_started_at=NULL,processed_at=now()
     WHERE id=$1 AND job_id=$2::uuid AND result_status='processing'
     RETURNING id`,
    [rowId, jobId, status, message.slice(0, 500), linkId],
  );
  if (changed.length) await updateJobCounters(jobId);
}

async function createIdempotentShortLink(
  jobId: string,
  rowNumber: number,
  destination: string,
  alias: string | undefined,
  description: string | undefined,
) {
  const existing = await getDatabase().query(
    `SELECT id,slug FROM smartlinks WHERE bulk_job_id=$1::uuid AND bulk_row_number=$2 LIMIT 1`,
    [jobId, rowNumber],
  );
  if (existing[0])
    return { id: String(existing[0].id), slug: String(existing[0].slug) };

  const custom = Boolean(alias);
  const detection = detectAppLink(destination);
  const appMetadata = detection?.recognized ? detection : null;
  const attempts = custom ? 1 : 30;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const slug = custom ? alias! : generateAutomaticSlug();
    const created = await getDatabase().query(
      `WITH allocation AS (
         SELECT nextval('smartlink_public_link_number_seq') AS number
       ), created AS (
         INSERT INTO smartlinks(
           name,slug,destination_url,fallback_url,status,source,internal_number,
           is_custom_alias,bulk_job_id,bulk_row_number,app_link_app,app_link_content_type,app_link_content_id
         )
         SELECT coalesce(nullif($4,''),'Link '||allocation.number::text),
           $1,$2,$2,'active','public_shortener',allocation.number,$3,$5::uuid,$6,
           $7::varchar(64),$8::varchar(64),$9::varchar(256)
         FROM allocation
         ON CONFLICT DO NOTHING
         RETURNING id,slug
       ), qr_design AS (
         INSERT INTO smartlink_qr_designs(smartlink_id)
         SELECT id FROM created ON CONFLICT(smartlink_id) DO NOTHING
         RETURNING smartlink_id
       ), qr_created AS (
         INSERT INTO smartlink_qr_events(smartlink_id,event_type)
         SELECT smartlink_id,'created' FROM qr_design RETURNING id
       )
       SELECT id,slug FROM created`,
      [
        slug,
        destination,
        custom,
        description ?? null,
        jobId,
        rowNumber,
        appMetadata?.appId ?? null,
        appMetadata?.contentTypeId ?? null,
        appMetadata?.contentId ?? null,
      ],
    );
    if (created[0]) return { id: String(created[0].id), slug: String(created[0].slug) };

    // A worker may have inserted the row before losing its lease. The unique
    // (bulk_job_id, bulk_row_number) key makes the retry return that same link.
    const afterConflict = await getDatabase().query(
      `SELECT id,slug FROM smartlinks WHERE bulk_job_id=$1::uuid AND bulk_row_number=$2 LIMIT 1`,
      [jobId, rowNumber],
    );
    if (afterConflict[0])
      return { id: String(afterConflict[0].id), slug: String(afterConflict[0].slug) };
    if (custom) return null;
  }
  return null;
}

async function applyTags(linkId: string, tagsValue: unknown) {
  if (!Array.isArray(tagsValue)) return;
  const tags = [
    ...new Set(
      tagsValue
        .filter((tag): tag is string => typeof tag === "string")
        .map((tag) => tag.trim().toLowerCase())
        .filter((tag) => tag.length > 0 && tag.length <= 40),
    ),
  ].slice(0, 20);
  if (!tags.length) return;
  await getDatabase().query(
    `INSERT INTO smartlink_tags(name)
     SELECT unnest($1::text[]) ON CONFLICT(name) DO NOTHING`,
    [tags],
  );
  await getDatabase().query(
    `INSERT INTO smartlink_tag_assignments(smartlink_id,tag_id)
     SELECT $1::uuid,id FROM smartlink_tags WHERE name=ANY($2::text[])
     ON CONFLICT DO NOTHING`,
    [linkId, tags],
  );
}

export async function processBulkJob(jobId: string, actor: string, chunkSize = 10) {
  if (!isUuid(jobId)) throw new Error("Invalid job ID.");
  const workerToken = randomUUID();
  const sql = getDatabase();
  const lease = await sql.query(
    `UPDATE smartlink_bulk_jobs SET
       status='running',started_at=coalesce(started_at,now()),
       attempt_count=attempt_count+1,worker_token=$3::uuid,
       locked_until=now()+interval '2 minutes',updated_at=now(),error_message=''
     WHERE id=$1::uuid AND actor_email=$2
       AND status IN ('queued','running')
       AND (worker_token IS NULL OR locked_until<=now())
     RETURNING id`,
    [jobId, actor, workerToken],
  );
  if (!lease.length) {
    const current = await getBulkJob(jobId, actor);
    if (!current) throw new Error("Import job not found.");
    return current;
  }

  try {
    // Recover rows abandoned by a worker whose two-minute lease expired.
    await sql.query(
      `UPDATE smartlink_bulk_job_rows SET result_status='pending',processing_started_at=NULL
       WHERE job_id=$1::uuid AND result_status='processing'
         AND processing_started_at<now()-interval '2 minutes'`,
      [jobId],
    );
    const claimed = (await sql.query(
      `WITH candidates AS (
         SELECT id FROM smartlink_bulk_job_rows
         WHERE job_id=$1::uuid AND result_status='pending'
         ORDER BY row_number LIMIT $2 FOR UPDATE SKIP LOCKED
       )
       UPDATE smartlink_bulk_job_rows r SET
         result_status='processing',processing_started_at=now(),
         attempt_count=attempt_count+1
       FROM candidates c WHERE r.id=c.id
       RETURNING r.id,r.row_number,r.destination_url,r.requested_slug,
         r.internal_description,r.source_row`,
      [jobId, Math.max(1, Math.min(25, Math.floor(chunkSize)))],
    )) as JobRow[];

    for (const row of claimed) {
      const state = await sql.query(
        `SELECT status,worker_token FROM smartlink_bulk_jobs
         WHERE id=$1::uuid AND actor_email=$2`,
        [jobId, actor],
      );
      if (
        state[0]?.status !== "running" ||
        String(state[0]?.worker_token ?? "") !== workerToken
      ) {
        await sql.query(
          `UPDATE smartlink_bulk_job_rows SET result_status='pending',processing_started_at=NULL
           WHERE id=$1 AND job_id=$2::uuid AND result_status='processing'`,
          [row.id, jobId],
        );
        break;
      }

      const publicUrl = publicDestinationUrl(row.destination_url);
      const destination = publicUrl ? canonicalizeHttpsUrl(publicUrl) : null;
      if (!destination) {
        await updateRow(
          jobId,
          row.id,
          "invalid",
          "Invalid or non-public HTTP/HTTPS destination.",
        );
        continue;
      }
      const alias = row.requested_slug?.trim() || undefined;
      if (alias && (!isValidCustomAlias(alias) || isReservedRoute(alias))) {
        await updateRow(
          jobId,
          row.id,
          "invalid",
          "Custom alias must be 4–7 allowed letters/numbers and cannot be reserved.",
        );
        continue;
      }

      const duplicateInJob = await sql.query(
        `SELECT 1 FROM smartlink_bulk_job_rows
         WHERE job_id=$1::uuid AND row_number<$2
           AND lower(destination_url)=lower($3)
           AND result_status IN ('created','processing','duplicate')
         LIMIT 1`,
        [jobId, row.row_number, destination],
      );
      if (duplicateInJob.length) {
        await updateRow(
          jobId,
          row.id,
          "duplicate",
          "Duplicate destination in this import.",
        );
        continue;
      }
      const duplicateExisting = await sql.query(
        `SELECT id FROM smartlinks
         WHERE lower(destination_url)=lower($1) AND deleted_at IS NULL
           AND NOT (bulk_job_id=$2::uuid AND bulk_row_number=$3)
         LIMIT 1`,
        [destination, jobId, row.row_number],
      );
      if (duplicateExisting.length) {
        await updateRow(
          jobId,
          row.id,
          "duplicate",
          "Destination already exists.",
          String(duplicateExisting[0].id),
        );
        continue;
      }

      try {
        const created = await createIdempotentShortLink(
          jobId,
          row.row_number,
          destination,
          alias,
          row.internal_description ?? undefined,
        );
        if (!created) {
          await updateRow(
            jobId,
            row.id,
            "alias_unavailable",
            "Custom alias is already in use.",
          );
          continue;
        }
        await applyTags(created.id, row.source_row?.tags);
        await updateRow(
          jobId,
          row.id,
          "created",
          `Created ${created.slug}`,
          created.id,
        );
      } catch (error) {
        logApiError(`bulk.import.row.${row.row_number}`, error);
        await updateRow(
          jobId,
          row.id,
          "failed",
          "Database or slug allocation failed. Retry this row.",
        );
      }
    }

    await updateJobCounters(jobId);
    await sql.query(
      `UPDATE smartlink_bulk_jobs j SET
         status=CASE
           WHEN j.status='cancelled' THEN 'cancelled'
           WHEN EXISTS (SELECT 1 FROM smartlink_bulk_job_rows r
             WHERE r.job_id=j.id AND r.result_status IN ('pending','processing')) THEN 'queued'
           ELSE 'completed' END,
         completed_at=CASE WHEN NOT EXISTS (SELECT 1 FROM smartlink_bulk_job_rows r
           WHERE r.job_id=j.id AND r.result_status IN ('pending','processing')) THEN now() ELSE NULL END,
         worker_token=NULL,locked_until=NULL,updated_at=now()
       WHERE j.id=$1::uuid AND j.actor_email=$2 AND j.worker_token=$3::uuid`,
      [jobId, actor, workerToken],
    );
  } catch (error) {
    logApiError("bulk.import.process", error);
    await sql.query(
      `UPDATE smartlink_bulk_jobs SET status='failed',error_message=$4,
         worker_token=NULL,locked_until=NULL,updated_at=now()
       WHERE id=$1::uuid AND actor_email=$2 AND worker_token=$3::uuid`,
      [
        jobId,
        actor,
        workerToken,
        error instanceof Error ? error.message.slice(0, 1000) : "Bulk worker failed.",
      ],
    );
  }

  const result = await getBulkJob(jobId, actor);
  if (!result) throw new Error("Import job not found.");
  return result;
}

export async function getBulkJob(jobId: string, actor: string) {
  if (!isUuid(jobId)) return null;
  const rows = await getDatabase().query(
    `SELECT id,status,total_rows,processed_rows,successful_rows,failed_rows,
       attempt_count,error_message,created_at,updated_at,completed_at
     FROM smartlink_bulk_jobs WHERE id=$1::uuid AND actor_email=$2`,
    [jobId, actor],
  );
  if (!rows[0]) return null;
  const breakdown = await getDatabase().query(
    `SELECT result_status,count(*)::int AS count
     FROM smartlink_bulk_job_rows WHERE job_id=$1::uuid
     GROUP BY result_status ORDER BY result_status`,
    [jobId],
  );
  return { ...(rows[0] as BulkJob), breakdown };
}

export async function cancelBulkJob(jobId: string, actor: string) {
  if (!isUuid(jobId)) return false;
  const rows = await getDatabase().query(
    `UPDATE smartlink_bulk_jobs SET status='cancelled',cancelled_at=now(),
       worker_token=NULL,locked_until=NULL,updated_at=now()
     WHERE id=$1::uuid AND actor_email=$2 AND status IN ('queued','running')
     RETURNING id`,
    [jobId, actor],
  );
  if (rows.length)
    await getDatabase()`INSERT INTO admin_audit_events(actor_email,action) VALUES (${actor},'bulk_import_job_cancelled')`;
  return rows.length > 0;
}

export async function retryBulkJob(jobId: string, actor: string) {
  if (!isUuid(jobId)) return false;
  const rows = await getDatabase().query(
    `WITH eligible AS (
       UPDATE smartlink_bulk_jobs SET status='queued',completed_at=NULL,
         cancelled_at=NULL,error_message='',worker_token=NULL,locked_until=NULL,updated_at=now()
       WHERE id=$1::uuid AND actor_email=$2
         AND status IN ('completed','cancelled','failed')
         AND EXISTS (SELECT 1 FROM smartlink_bulk_job_rows r WHERE r.job_id=smartlink_bulk_jobs.id
           AND r.result_status IN ('failed','alias_unavailable','processing','pending'))
       RETURNING id
     ), reset AS (
       UPDATE smartlink_bulk_job_rows SET result_status='pending',
         processing_started_at=NULL,processed_at=NULL,result_message=''
       WHERE job_id=(SELECT id FROM eligible)
         AND result_status IN ('failed','alias_unavailable','processing','pending')
       RETURNING id
     )
     SELECT (SELECT count(*)::int FROM reset) AS reset_count,
       (SELECT id FROM eligible) AS id`,
    [jobId, actor],
  );
  const resetCount = Number(rows[0]?.reset_count ?? 0);
  if (resetCount > 0) {
    await updateJobCounters(jobId);
    await getDatabase()`INSERT INTO admin_audit_events(actor_email,action) VALUES (${actor},'bulk_import_job_retried')`;
  }
  return resetCount > 0;
}

export async function failedRowsCsv(jobId: string, actor: string) {
  if (!isUuid(jobId)) throw new Error("Invalid job ID.");
  const rows = (await getDatabase().query(
    `SELECT r.row_number,r.destination_url,r.requested_slug,r.result_status,r.result_message
     FROM smartlink_bulk_job_rows r JOIN smartlink_bulk_jobs j ON j.id=r.job_id
     WHERE r.job_id=$1::uuid AND j.actor_email=$2
       AND r.result_status IN ('invalid','duplicate','alias_unavailable','failed')
     ORDER BY r.row_number`,
    [jobId, actor],
  )) as Array<{
    row_number: number;
    destination_url: string | null;
    requested_slug: string | null;
    result_status: string;
    result_message: string;
  }>;
  const quote = (value: unknown) => {
    let raw = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(raw)) raw = `'${raw}`;
    return `"${raw.replace(/"/g, '""')}"`;
  };
  return [
    "row,destination_url,requested_slug,status,reason",
    ...rows.map((row) =>
      [
        row.row_number,
        row.destination_url,
        row.requested_slug,
        row.result_status,
        row.result_message,
      ]
        .map(quote)
        .join(","),
    ),
  ].join("\r\n");
}

export function newIdempotencyKey() {
  return randomUUID().replace(/-/g, "");
}
