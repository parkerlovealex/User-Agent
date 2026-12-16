import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { getDatabase } from "./database";
import { fetchPublicUrl, robotsAllows, robotsCrawlDelaySeconds } from "./safe-remote-url";
import {
  compareDeviceSignals,
  extractDeviceFacts,
  isAllowedResearchUrl,
  parseRetryAfter,
  researchCacheKey,
  retryDelaySeconds,
  sourceRequestRetryable,
  validateCandidateValue,
} from "./device-research-core.mjs";

const SOURCE = {
  key: "wikipedia_en",
  version: "mediawiki-rest-v1-2026-12",
} as const;
const CACHE_POSITIVE_DAYS = 30;
const CACHE_NEGATIVE_DAYS = 7;
const MAX_RESEARCH_BATCH = 2;
const MAX_SIGNAL_ROWS = 5_000;
const MAX_WORKER_MS = 48_000;
const MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS = 35;

type QueueItem = {
  model_code: string;
  attempt_count: number;
};

type SourceReservation = {
  ok: boolean;
  waitMs: number;
  disabled: boolean;
  budgetExhausted: boolean;
};

type ResearchResult = {
  sourceUrl: string;
  sourceTitle: string;
  sourceDate: string | null;
  sourceLicense: string | null;
  contentHash: string;
  fields: Record<string, unknown>;
  notes: Record<string, string>;
};

class ResearchError extends Error {
  retryAfterSeconds: number;
  permanent: boolean;
  constructor(message: string, options: { retryAfterSeconds?: number; permanent?: boolean } = {}) {
    super(message);
    this.name = "ResearchError";
    this.retryAfterSeconds = options.retryAfterSeconds ?? 0;
    this.permanent = options.permanent ?? false;
  }
}

function researchUserAgent() {
  const configured = process.env.DEVICE_RESEARCH_CONTACT_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "";
  let contact: URL;
  try {
    contact = new URL(configured);
  } catch {
    throw new ResearchError(
      "Set DEVICE_RESEARCH_CONTACT_URL to a public HTTPS contact page before enabling research.",
      { permanent: true },
    );
  }
  if (
    contact.protocol !== "https:" ||
    !contact.hostname.includes(".") ||
    contact.username.length > 0 ||
    contact.password.length > 0 ||
    ["localhost", "127.0.0.1", "::1"].includes(contact.hostname)
  ) {
    throw new ResearchError(
      "The research User-Agent requires a public HTTPS contact URL.",
      { permanent: true },
    );
  }
  return `CPA-Smartlink-DeviceResearch/2.5 (${contact.origin}${contact.pathname})`;
}

function safeSourceHop(url: URL) {
  if (!isAllowedResearchUrl(url.href)) {
    throw new ResearchError("Research source redirected outside its fixed HTTPS host/path allowlist.", {
      permanent: true,
    });
  }
}

function parseJsonResponse(body: Buffer, contentType: string | null) {
  if (!contentType?.toLowerCase().includes("application/json")) {
    throw new ResearchError("The public source returned an unexpected content type.", {
      permanent: true,
    });
  }
  try {
    return JSON.parse(body.toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new ResearchError("The public source returned invalid JSON.");
  }
}

async function reserveSourceRequest(): Promise<SourceReservation> {
  const sql = getDatabase();
  const rows = await sql.query(
    `UPDATE device_research_sources
     SET requests_today=CASE WHEN budget_reset_at<CURRENT_DATE THEN 1 ELSE requests_today+1 END,
         budget_reset_at=CURRENT_DATE,
         last_request_at=now(),
         updated_at=now()
     WHERE source_key=$1::varchar(40)
       AND enabled=true
       AND source_status='active'
       AND (blocked_until IS NULL OR blocked_until<=now())
       AND (CASE WHEN budget_reset_at<CURRENT_DATE THEN 0 ELSE requests_today END)<daily_budget
       AND (last_request_at IS NULL OR last_request_at<=now()-make_interval(secs=>min_interval_seconds))
     RETURNING min_interval_seconds`,
    [SOURCE.key],
  );
  if (rows.length) return { ok: true, waitMs: 0, disabled: false, budgetExhausted: false };

  const state = (await sql.query(
    `SELECT enabled,source_status,blocked_until,requests_today,daily_budget,budget_reset_at,
            last_request_at,min_interval_seconds
     FROM device_research_sources WHERE source_key=$1::varchar(40)`,
    [SOURCE.key],
  )) as Array<{
    enabled: boolean;
    source_status: string;
    blocked_until: Date | string | null;
    requests_today: number;
    daily_budget: number;
    budget_reset_at: Date | string;
    last_request_at: Date | string | null;
    min_interval_seconds: number;
  }>;
  const row = state[0];
  if (
    !row ||
    !row.enabled ||
    row.source_status !== "active" ||
    Number(row.min_interval_seconds) > MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS
  ) {
    return { ok: false, waitMs: 0, disabled: true, budgetExhausted: false };
  }
  const resetDate = row.budget_reset_at instanceof Date
    ? row.budget_reset_at.toISOString().slice(0, 10)
    : String(row.budget_reset_at).slice(0, 10);
  const budgetUsed = resetDate < new Date().toISOString().slice(0, 10)
    ? 0
    : Number(row.requests_today);
  if (budgetUsed >= Number(row.daily_budget)) {
    return { ok: false, waitMs: 86_400_000, disabled: false, budgetExhausted: true };
  }
  if (row.blocked_until && new Date(row.blocked_until).getTime() > Date.now()) {
    return {
      ok: false,
      waitMs: new Date(row.blocked_until).getTime() - Date.now(),
      disabled: false,
      budgetExhausted: false,
    };
  }
  if (row.last_request_at) {
    const nextAt = new Date(row.last_request_at).getTime() + Number(row.min_interval_seconds) * 1000;
    return {
      ok: false,
      waitMs: Math.max(0, nextAt - Date.now()),
      disabled: false,
      budgetExhausted: false,
    };
  }
  return { ok: false, waitMs: 0, disabled: false, budgetExhausted: false };
}

async function waitAndReserve(startedAt: number) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const reservation = await reserveSourceRequest();
    if (reservation.ok) return;
    if (reservation.disabled) {
      throw new ResearchError("The public research source is paused or blocked.", { permanent: true });
    }
    if (reservation.budgetExhausted) {
      throw new ResearchError("The source's daily request budget is exhausted.", {
        retryAfterSeconds: 86_400,
      });
    }
    if (reservation.waitMs > 0 && reservation.waitMs <= MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS * 1000 &&
        Date.now() - startedAt + reservation.waitMs < MAX_WORKER_MS - 5_000) {
      await sleep(reservation.waitMs + 100);
      continue;
    }
    throw new ResearchError("The source rate-limit slot is not yet available.", {
      retryAfterSeconds: Math.max(8, Math.ceil(reservation.waitMs / 1000)),
    });
  }
  throw new ResearchError("The source request slot was claimed by another worker.", {
    retryAfterSeconds: 60,
  });
}

async function fetchSourceUrl(url: string, startedAt: number, allowNotFound = false) {
  if (!isAllowedResearchUrl(url)) {
    throw new ResearchError("Research URL is outside the fixed source allowlist.", { permanent: true });
  }
  const userAgent = researchUserAgent();
  await waitAndReserve(startedAt);
  const result = await fetchPublicUrl(url, {
    maxRedirects: 2,
    maxBytes: 256 * 1024,
    maxTotalDurationMs: 5_000,
    userAgent,
    beforeHop: async (hop) => safeSourceHop(hop),
  });
  if (sourceRequestRetryable(result.status)) {
    throw new ResearchError(`Public source returned HTTP ${result.status}.`, {
      retryAfterSeconds: parseRetryAfter(result.retryAfter),
    });
  }
  if (result.status === 401 || result.status === 403 || ((!allowNotFound) && (result.status === 404 || result.status === 410))) {
    throw new ResearchError(`Public source returned HTTP ${result.status}; source lookup stopped.`, {
      permanent: true,
    });
  }
  if (allowNotFound && (result.status === 404 || result.status === 410)) return result;
  if (result.status < 200 || result.status >= 300) {
    throw new ResearchError(`Public source returned HTTP ${result.status}.`, {
      retryAfterSeconds: 300,
    });
  }
  if (!isAllowedResearchUrl(result.finalUrl)) {
    throw new ResearchError("The final source URL is not allowlisted.", { permanent: true });
  }
  return result;
}

async function ensureRobotsPolicy(startedAt: number) {
  const sql = getDatabase();
  const rows = (await sql.query(
    `SELECT robots_checked_at,robots_allowed
     FROM device_research_sources WHERE source_key=$1::varchar(40)`,
    [SOURCE.key],
  )) as Array<{ robots_checked_at: Date | string | null; robots_allowed: boolean | null }>;
  const row = rows[0];
  const checkedAt = row?.robots_checked_at ? new Date(row.robots_checked_at).getTime() : 0;
  if (row?.robots_allowed === true && Date.now() - checkedAt < 24 * 60 * 60 * 1000) return;
  if (row?.robots_allowed === false && Date.now() - checkedAt < 24 * 60 * 60 * 1000) {
    throw new ResearchError("robots.txt disallows the research API path; source remains blocked.", {
      permanent: true,
    });
  }

  const robots = await fetchSourceUrl("https://en.wikipedia.org/robots.txt", startedAt, true);
  let allowed: boolean;
  let crawlDelay = 0;
  if (robots.status === 404 || robots.status === 410) {
    allowed = true;
  } else if (robots.status === 401 || robots.status === 403) {
    allowed = false;
  } else if (
    robots.status >= 200 &&
    robots.status < 300 &&
    robots.contentType?.toLowerCase().includes("text/plain")
  ) {
    const policy = robots.body.toString("utf8");
    allowed =
      robotsAllows(policy, "/w/rest.php/v1/search/page", "CPA-Smartlink-DeviceResearch") &&
      robotsAllows(policy, "/w/rest.php/v1/page/", "CPA-Smartlink-DeviceResearch");
    crawlDelay = robotsCrawlDelaySeconds(policy, "CPA-Smartlink-DeviceResearch");
  } else {
    throw new ResearchError("robots.txt policy could not be verified; no research request was sent.", {
      retryAfterSeconds: 3_600,
    });
  }
  await sql.query(
    `UPDATE device_research_sources
     SET robots_checked_at=now(),robots_allowed=$2::boolean,
         min_interval_seconds=greatest(min_interval_seconds,$3::smallint),
         source_status=CASE WHEN $2::boolean THEN 'active' ELSE 'blocked' END,
         enabled=CASE WHEN $2::boolean THEN enabled ELSE false END,
         last_error=CASE WHEN $2::boolean THEN NULL ELSE 'robots.txt disallows /w/rest.php/v1/search/page' END,
         updated_at=now()
     WHERE source_key=$1::varchar(40)`,
    [SOURCE.key, allowed, crawlDelay],
  );
  if (!allowed) {
    throw new ResearchError("robots.txt disallows the research API path; source disabled.", {
      permanent: true,
    });
  }
  if (crawlDelay > MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS) {
    throw new ResearchError(
      "robots.txt Crawl-delay exceeds the bounded worker window; source paused rather than bypassing the policy.",
      { permanent: true },
    );
  }
}

function pageSourceUrl(key: string) {
  if (
    typeof key !== "string" ||
    key.length < 1 ||
    key.length > 200 ||
    !/^[A-Za-z0-9_().,' -]+$/.test(key) ||
    key.includes("..")
  ) {
    throw new ResearchError("The public search result returned an invalid page key.", { permanent: true });
  }
  const slug = encodeURIComponent(key.replace(/ /g, "_"));
  const url = `https://en.wikipedia.org/wiki/${slug}`;
  if (!isAllowedResearchUrl(url)) {
    throw new ResearchError("The public search result returned a non-allowlisted page URL.", {
      permanent: true,
    });
  }
  return url;
}

async function researchModel(modelCode: string, startedAt: number): Promise<{
  result: ResearchResult | null;
  etag: string | null;
  lastModified: string | null;
}> {
  await ensureRobotsPolicy(startedAt);
  const searchUrl = new URL("https://en.wikipedia.org/w/rest.php/v1/search/page");
  searchUrl.searchParams.set("q", modelCode);
  searchUrl.searchParams.set("limit", "5");
  const searchResponse = await fetchSourceUrl(searchUrl.href, startedAt);
  const search = parseJsonResponse(searchResponse.body, searchResponse.contentType);
  const pages = Array.isArray(search.pages) ? search.pages as Array<Record<string, unknown>> : [];
  const match = pages.find((page) =>
    exactMatchForPage(page, modelCode),
  );
  if (!match || typeof match.key !== "string" || typeof match.title !== "string") {
    return { result: null, etag: searchResponse.etag, lastModified: searchResponse.lastModified };
  }

  const sourceUrl = pageSourceUrl(match.key);
  const pageKey = encodeURIComponent(String(match.key).replace(/ /g, "_"));
  const pageApiUrl = `https://en.wikipedia.org/w/rest.php/v1/page/${pageKey}`;
  const pageResponse = await fetchSourceUrl(pageApiUrl, startedAt);
  const page = parseJsonResponse(pageResponse.body, pageResponse.contentType);
  const wikitext = typeof page.source === "string" ? page.source : "";
  if (!wikitext || !new RegExp(
    `(^|[^A-Z0-9])${modelCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^A-Z0-9])`,
    "i",
  ).test(`${String(page.title ?? match.title)}\n${wikitext}`)) {
    return { result: null, etag: pageResponse.etag, lastModified: pageResponse.lastModified };
  }
  const title = typeof page.title === "string" ? page.title : String(match.title);
  const facts = extractDeviceFacts(title, wikitext, modelCode);
  if (!facts.matched || !Object.keys(facts.fields).length) {
    return { result: null, etag: pageResponse.etag, lastModified: pageResponse.lastModified };
  }
  const latest = page.latest && typeof page.latest === "object"
    ? page.latest as Record<string, unknown>
    : {};
  const sourceDate = typeof latest.timestamp === "string" &&
    !Number.isNaN(Date.parse(latest.timestamp))
    ? new Date(latest.timestamp).toISOString()
    : null;
  const license = page.license && typeof page.license === "object"
    ? (page.license as Record<string, unknown>).title
    : null;
  const contentHash = createHash("sha256").update(wikitext).digest("hex");
  return {
    result: {
      sourceUrl,
      sourceTitle: facts.sourceTitle ?? title,
      sourceDate,
      sourceLicense: typeof license === "string" ? license.slice(0, 160) : null,
      contentHash,
      fields: facts.fields,
      notes: facts.notes,
    },
    etag: pageResponse.etag,
    lastModified: pageResponse.lastModified,
  };
}

function exactMatchForPage(page: Record<string, unknown>, modelCode: string) {
  const title = typeof page.title === "string" ? page.title : "";
  const excerpt = typeof page.excerpt === "string" ? page.excerpt.replace(/<[^>]*>/g, " ") : "";
  return /(^|[^A-Z0-9])/i.test(modelCode) &&
    new RegExp(`(^|[^A-Z0-9])${modelCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^A-Z0-9])`, "i")
      .test(`${title}\n${excerpt}`);
}

async function writeCandidate(modelCode: string, result: ResearchResult) {
  if (!isAllowedResearchUrl(result.sourceUrl)) {
    throw new ResearchError("Candidate source URL failed the host allowlist.", { permanent: true });
  }
  const validatedFields = Object.entries(result.fields)
    .map(([field, value]) => ({ field, checked: validateCandidateValue(field, value) }))
    .filter((entry) => entry.checked.ok);
  if (!validatedFields.length) return false;
  const sql = getDatabase();
  const inserted = await sql.query(
    `INSERT INTO device_research_candidates(
       model_code,source_key,source_url,source_title,source_date,source_license,
       source_content_hash,extraction_note,status
     ) VALUES (
       $1::varchar(40),$2::varchar(40),$3::text,$4::varchar(240),$5::timestamptz,
       $6::varchar(160),$7::char(64),$8::varchar(1000),'pending'
     )
     ON CONFLICT(model_code,source_key,source_content_hash) DO NOTHING
     RETURNING id`,
    [
      modelCode,
      SOURCE.key,
      result.sourceUrl,
      result.sourceTitle,
      result.sourceDate,
      result.sourceLicense,
      result.contentHash,
      "Exact model-code token found in the page source. Only explicit infobox labels were parsed. All values remain candidate-grade until reviewed. Wikipedia content is subject to its displayed license and attribution requirements.",
    ],
  );
  let candidateId = inserted[0]?.id as number | undefined;
  if (!candidateId) {
    const existing = await sql.query(
      `SELECT id FROM device_research_candidates
       WHERE model_code=$1::varchar(40) AND source_key=$2::varchar(40)
         AND source_content_hash=$3::char(64) LIMIT 1`,
      [modelCode, SOURCE.key, result.contentHash],
    );
    candidateId = existing[0]?.id as number | undefined;
  }
  if (!candidateId) return false;

  for (const entry of validatedFields) {
    await sql.query(
      `INSERT INTO device_research_candidate_fields(
         candidate_id,field_name,candidate_value,extraction_note
       ) VALUES ($1::bigint,$2::varchar(80),$3::jsonb,$4::varchar(1000))
       ON CONFLICT(candidate_id,field_name) DO NOTHING`,
      [
        candidateId,
        entry.field,
        JSON.stringify(entry.checked.value),
        result.notes[entry.field] ?? "Candidate extracted from a public source; manual review required.",
      ],
    );
  }
  return true;
}

async function saveResearchCache(
  modelCode: string,
  result: ResearchResult | null,
  etag: string | null,
  lastModified: string | null,
) {
  const key = researchCacheKey(modelCode, SOURCE.key, SOURCE.version);
  const payload = result
    ? {
        source_url: result.sourceUrl,
        source_title: result.sourceTitle,
        source_date: result.sourceDate,
        source_license: result.sourceLicense,
        content_hash: result.contentHash,
        fields: result.fields,
        notes: result.notes,
      }
    : { reason: "No exact public page with extractable labelled device facts." };
  await getDatabase().query(
    `INSERT INTO device_research_cache(
       cache_key,model_code,source_key,source_version,etag,last_modified,
       result_payload,is_negative,fetched_at,expires_at
     ) VALUES (
       $1::varchar(200),$2::varchar(40),$3::varchar(40),$4::varchar(60),
       $5::varchar(500),$6::varchar(200),$7::jsonb,$8::boolean,now(),
       now()+CASE WHEN $8::boolean THEN interval '7 days' ELSE interval '30 days' END
     )
     ON CONFLICT(cache_key) DO UPDATE SET
       etag=EXCLUDED.etag,last_modified=EXCLUDED.last_modified,
       result_payload=EXCLUDED.result_payload,is_negative=EXCLUDED.is_negative,
       fetched_at=now(),expires_at=EXCLUDED.expires_at`,
    [key, modelCode, SOURCE.key, SOURCE.version, etag, lastModified, JSON.stringify(payload), !result],
  );
}

async function cachedResearch(modelCode: string): Promise<ResearchResult | null | undefined> {
  const key = researchCacheKey(modelCode, SOURCE.key, SOURCE.version);
  const rows = (await getDatabase().query(
    `SELECT result_payload,is_negative FROM device_research_cache
     WHERE cache_key=$1::varchar(200) AND expires_at>now() LIMIT 1`,
    [key],
  )) as Array<{ result_payload: Record<string, unknown>; is_negative: boolean }>;
  const row = rows[0];
  if (!row) return undefined;
  if (row.is_negative) return null;
  const payload = row.result_payload;
  if (
    typeof payload.source_url !== "string" ||
    typeof payload.source_title !== "string" ||
    typeof payload.content_hash !== "string" ||
    !payload.fields || typeof payload.fields !== "object" ||
    !isAllowedResearchUrl(payload.source_url)
  ) return undefined;
  return {
    sourceUrl: payload.source_url,
    sourceTitle: payload.source_title,
    sourceDate: typeof payload.source_date === "string" ? payload.source_date : null,
    sourceLicense: typeof payload.source_license === "string" ? payload.source_license : null,
    contentHash: payload.content_hash,
    fields: payload.fields as Record<string, unknown>,
    notes: payload.notes && typeof payload.notes === "object"
      ? payload.notes as Record<string, string>
      : {},
  };
}

async function completeQueue(
  modelCode: string,
  sourceStatus: "completed" | "retrying" | "blocked",
  delaySeconds = 0,
  error = "",
  resultNote = "",
) {
  await getDatabase().query(
    `UPDATE device_catalog_missing_queue
     SET status=$2::text,
         next_attempt_at=CASE WHEN $2='completed'
           THEN now()+CASE WHEN $3::integer>0 THEN make_interval(secs=>$3::integer) ELSE interval '30 days' END
           ELSE now()+make_interval(secs=>greatest($3::integer,1)) END,
         completed_at=CASE WHEN $2='completed' THEN now() ELSE NULL END,
         last_error=NULLIF($4::text,''),
         last_result_note=CASE WHEN $2::text='completed' THEN NULLIF($6::text,'') ELSE NULL END,
         locked_at=NULL,locked_by=NULL,last_source_key=$5::varchar(40),updated_at=now()
     WHERE model_code=$1::varchar(40)`,
    [modelCode, sourceStatus, delaySeconds, error.slice(0, 500), SOURCE.key, resultNote.slice(0, 500)],
  );
}

async function markSourceFailure(error: ResearchError) {
  if (error.permanent) {
    await getDatabase().query(
      `UPDATE device_research_sources
       SET source_status='blocked',enabled=false,last_error=$2::varchar(500),updated_at=now()
       WHERE source_key=$1::varchar(40)`,
      [SOURCE.key, error.message.slice(0, 500)],
    );
  } else if (error.retryAfterSeconds > 0) {
    await getDatabase().query(
      `UPDATE device_research_sources
       SET blocked_until=greatest(coalesce(blocked_until,now()),
           now()+make_interval(secs=>$2::integer)),
           last_error=$3::varchar(500),updated_at=now()
       WHERE source_key=$1::varchar(40)`,
      [SOURCE.key, Math.min(86_400, error.retryAfterSeconds), error.message.slice(0, 500)],
    );
  }
}

async function processQueueItem(item: QueueItem, startedAt: number, counts: { cacheHits: number; candidates: number }) {
  const cache = await cachedResearch(item.model_code);
  let result: ResearchResult | null;
  let expiresInSeconds = 0;
  if (cache !== undefined) {
    counts.cacheHits++;
    result = cache;
    expiresInSeconds = cache ? CACHE_POSITIVE_DAYS * 86_400 : CACHE_NEGATIVE_DAYS * 86_400;
  } else {
    const researched = await researchModel(item.model_code, startedAt);
    result = researched.result;
    await saveResearchCache(item.model_code, result, researched.etag, researched.lastModified);
    expiresInSeconds = result ? CACHE_POSITIVE_DAYS * 86_400 : CACHE_NEGATIVE_DAYS * 86_400;
  }
  let candidateSaved = false;
  if (result) {
    candidateSaved = await writeCandidate(item.model_code, result);
    if (candidateSaved) counts.candidates++;
  }
  const resultNote = !result
    ? "No exact model-code page or no explicit labeled device facts; catalog values remain empty."
    : candidateSaved
      ? "Exact public page matched. Candidate-grade field evidence is stored separately for admin review."
      : "A page matched, but no extracted field passed catalog validation; catalog values remain empty.";
  await completeQueue(item.model_code, "completed", expiresInSeconds, "", resultNote);
  return "completed" as const;
}

export async function processDeviceResearchBatch(requestedLimit = MAX_RESEARCH_BATCH) {
  const limit = Math.max(1, Math.min(MAX_RESEARCH_BATCH, Math.floor(requestedLimit)));
  const startedAt = Date.now();
  const workerId = randomUUID();
  const items = (await getDatabase().query(
    `WITH due AS (
       SELECT model_code
       FROM device_catalog_missing_queue
       WHERE (
         status IN ('pending','queued','retrying')
         OR (status='running' AND locked_at<now()-interval '10 minutes')
         OR (status='completed' AND next_attempt_at<=now())
       )
         AND (locked_at IS NULL OR locked_at<now()-interval '10 minutes')
         AND cardinality(missing_fields)>0
         AND next_attempt_at<=now()
       ORDER BY next_attempt_at,updated_at,model_code
       LIMIT $1::integer
       FOR UPDATE SKIP LOCKED
     )
     UPDATE device_catalog_missing_queue q
     SET status='running',locked_at=now(),locked_by=$2::uuid,
         attempt_count=attempt_count+1,last_attempt_at=now(),
         last_error=NULL,last_result_note=NULL,updated_at=now()
     FROM due
     WHERE q.model_code=due.model_code
     RETURNING q.model_code,q.attempt_count`,
    [limit, workerId],
  )) as QueueItem[];

  const counts = { claimed: items.length, completed: 0, retrying: 0, blocked: 0, cacheHits: 0, candidates: 0 };
  for (const item of items) {
    if (Date.now() - startedAt > MAX_WORKER_MS - 4_000) {
      await completeQueue(item.model_code, "retrying", 60, "Worker time budget reached; deferred to next run.");
      counts.retrying++;
      continue;
    }
    try {
      await processQueueItem(item, startedAt, counts);
      counts.completed++;
    } catch (caught) {
      const error = caught instanceof ResearchError
        ? caught
        : new ResearchError("Research request failed; retry scheduled.");
      await markSourceFailure(error);
      const permanent = error.permanent || item.attempt_count >= 5;
      const retrySeconds = permanent
        ? 0
        : retryDelaySeconds(item.attempt_count, error.retryAfterSeconds) + Math.floor(Math.random() * 15);
      await completeQueue(
        item.model_code,
        permanent ? "blocked" : "retrying",
        retrySeconds,
        error.message,
      );
      if (permanent) counts.blocked++;
      else counts.retrying++;
    }
  }
  return counts;
}

function addFrequency(map: Map<string, { value: unknown; count: number }>, value: unknown) {
  if (value === null || value === undefined || value === "") return;
  if (typeof value === "number" && (!Number.isFinite(value) || value <= 0)) return;
  if (typeof value === "string" && value.length > 240) return;
  const key = JSON.stringify(value);
  const entry = map.get(key);
  if (entry) entry.count++;
  else map.set(key, { value, count: 1 });
}

function frequencyRows(map: Map<string, { value: unknown; count: number }>) {
  return [...map.values()]
    .sort((a, b) => b.count - a.count || JSON.stringify(a.value).localeCompare(JSON.stringify(b.value)))
    .slice(0, 5);
}

export async function runDeviceSignalMatching(requestedLimit = 100) {
  const limit = Math.max(1, Math.min(250, Math.floor(requestedLimit)));
  await getDatabase().query(
    `DELETE FROM device_catalog_signal_matches WHERE expires_at<=now()`,
  );
  const rows = (await getDatabase().query(
    `SELECT deep_ua_signals,clicked_at
     FROM smartlink_clicks
     WHERE consent_status='accepted' AND expires_at>now()
       AND clicked_at>=now()-interval '90 days'
       AND deep_ua_signals->>'modelCodeSource'='user_agent'
       AND deep_ua_signals->>'modelCode' IS NOT NULL
     ORDER BY clicked_at DESC
     LIMIT $1::integer`,
    [MAX_SIGNAL_ROWS],
  )) as Array<{ deep_ua_signals: Record<string, unknown>; clicked_at: Date | string }>;

  const groups = new Map<string, {
    samples: number;
    firstSeen: number;
    lastSeen: number;
    cpu: Map<string, { value: unknown; count: number }>;
    gpu: Map<string, { value: unknown; count: number }>;
    ram: Map<string, { value: unknown; count: number }>;
    screen: Map<string, { value: unknown; count: number }>;
  }>();
  for (const row of rows) {
    const deep = row.deep_ua_signals ?? {};
    const modelCode = typeof deep.modelCode === "string" ? deep.modelCode.toUpperCase() : "";
    if (!/^[A-Z0-9][A-Z0-9._-]{1,39}$/.test(modelCode)) continue;
    const timestamp = new Date(row.clicked_at).getTime();
    let group = groups.get(modelCode);
    if (!group) {
      group = {
        samples: 0,
        firstSeen: timestamp,
        lastSeen: timestamp,
        cpu: new Map(),
        gpu: new Map(),
        ram: new Map(),
        screen: new Map(),
      };
      groups.set(modelCode, group);
    }
    group.samples++;
    group.firstSeen = Math.min(group.firstSeen, timestamp);
    group.lastSeen = Math.max(group.lastSeen, timestamp);
    addFrequency(group.cpu, Number(deep.logicalCpuCores) > 0 ? Number(deep.logicalCpuCores) : null);
    addFrequency(group.gpu, deep.gpuRenderer);
    addFrequency(group.ram, Number(deep.memoryGiB) > 0 ? Number(deep.memoryGiB) : null);
    const width = Number(deep.estimatedPhysicalWidthPx);
    const height = Number(deep.estimatedPhysicalHeightPx);
    if (width > 0 && height > 0) addFrequency(group.screen, { width, height });
  }

  const modelCodes = [...groups.entries()]
    .filter(([, group]) => group.samples >= 2)
    .sort((a, b) => b[1].lastSeen - a[1].lastSeen)
    .slice(0, limit)
    .map(([modelCode]) => modelCode);
  if (!modelCodes.length) return { modelsProcessed: 0, matchesWritten: 0, needsReview: 0 };

  const catalogs = (await getDatabase().query(
    `SELECT model_code,cpu_cores,gpu,ram_options,screen_resolution_px,
            field_evidence,evidence_grade_per_field
     FROM device_catalog
     WHERE model_code=ANY($1::varchar(40)[])`,
    [modelCodes],
  )) as Array<Record<string, unknown> & { model_code: string }>;
  const catalogByCode = new Map(catalogs.map((catalog) => [catalog.model_code, catalog]));
  let matchesWritten = 0;
  let needsReview = 0;

  for (const modelCode of modelCodes) {
    const group = groups.get(modelCode)!;
    const catalog = catalogByCode.get(modelCode);
    if (!catalog) continue;
    const observed = {
      cpu: frequencyRows(group.cpu),
      gpu: frequencyRows(group.gpu),
      ram: frequencyRows(group.ram),
      screen: frequencyRows(group.screen),
    };
    const result = compareDeviceSignals(catalog, observed);
    if (result.compared_signal_count === 0) continue;
    const observedSignals = {
      samples: group.samples,
      cpu: observed.cpu,
      gpu: observed.gpu,
      ram: observed.ram,
      screen: observed.screen,
      window_days: 90,
    };
    const signatureMaterial = {
      modelCode,
      signalValues: {
        cpu: observed.cpu.filter((entry) => entry.count >= 2).map((entry) => entry.value),
        gpu: observed.gpu.filter((entry) => entry.count >= 2).map((entry) => entry.value),
        ram: observed.ram.filter((entry) => entry.count >= 2).map((entry) => entry.value),
        screen: observed.screen.filter((entry) => entry.count >= 2).map((entry) => entry.value),
      },
      catalogComparisons: Object.fromEntries(
        Object.entries(result.comparisons).map(([field, comparison]) => [
          field,
          {
            state: comparison.state,
            catalog_value: comparison.catalog_value,
            catalog_grade: comparison.catalog_grade,
            source_url: comparison.source_url,
          },
        ]),
      ),
    };
    const signatureHash = createHash("sha256")
      .update(JSON.stringify(signatureMaterial))
      .digest("hex");
    await getDatabase().query(
      `INSERT INTO device_catalog_signal_matches(
         model_code,signature_hash,observation_count,observed_signals,comparisons,
         compared_signal_count,compatible_count,ambiguous_count,conflict_count,
         confidence,status,first_seen_at,last_seen_at,expires_at
       ) VALUES (
         $1::varchar(40),$2::char(64),$3::integer,$4::jsonb,$5::jsonb,
         $6::smallint,$7::smallint,$8::smallint,$9::smallint,$10::smallint,
         $11::varchar(20),$12::timestamptz,$13::timestamptz,
         $13::timestamptz+interval '90 days'
       )
       ON CONFLICT(model_code,signature_hash) DO UPDATE SET
         observation_count=EXCLUDED.observation_count,
         observed_signals=EXCLUDED.observed_signals,
         comparisons=EXCLUDED.comparisons,
         compared_signal_count=EXCLUDED.compared_signal_count,
         compatible_count=EXCLUDED.compatible_count,
         ambiguous_count=EXCLUDED.ambiguous_count,
         conflict_count=EXCLUDED.conflict_count,
         confidence=EXCLUDED.confidence,
         status=CASE WHEN device_catalog_signal_matches.status IN ('acknowledged','ignored')
           THEN device_catalog_signal_matches.status ELSE EXCLUDED.status END,
         last_seen_at=EXCLUDED.last_seen_at,
         expires_at=EXCLUDED.last_seen_at+interval '90 days',updated_at=now()`,
      [
        modelCode,
        signatureHash,
        group.samples,
        JSON.stringify(observedSignals),
        JSON.stringify({
          ...result.comparisons,
          model_match_suggested: false,
          candidate_only: result.candidate_only,
        }),
        result.compared_signal_count,
        result.compatible_count,
        result.ambiguous_count,
        result.conflict_count,
        result.confidence,
        result.status,
        new Date(group.firstSeen).toISOString(),
        new Date(group.lastSeen).toISOString(),
      ],
    );
    matchesWritten++;
    if (result.status === "needs_review") needsReview++;
  }
  return { modelsProcessed: modelCodes.length, matchesWritten, needsReview };
}

async function finalizeCandidateReview(
  candidateId: number,
  field: string,
  modelCode: string,
  reviewer: string,
  decision: "approved" | "rejected",
  catalogUnchanged = false,
) {
  const sql = getDatabase();
  await sql.query(
    `UPDATE device_research_candidates c
     SET status=CASE
       WHEN NOT EXISTS (
         SELECT 1 FROM device_research_candidate_fields f
         WHERE f.candidate_id=c.id AND f.review_status='pending'
       ) THEN CASE
         WHEN EXISTS (SELECT 1 FROM device_research_candidate_fields f WHERE f.candidate_id=c.id AND f.review_status='approved')
         THEN 'approved' ELSE 'rejected' END
       ELSE 'partial' END,
       reviewed_by=$2::text,reviewed_at=now()
     WHERE c.id=$1::bigint`,
    [candidateId, reviewer],
  );
  await sql.query(
    `INSERT INTO admin_audit_events(actor_email,action,metadata)
     VALUES ($1::text,'device_research_reviewed',
       jsonb_build_object(
         'candidate_id',$2::bigint,'field',$3::text,'decision',$4::text,
         'model_code',$5::text,'catalog_unchanged',$6::boolean
       ))`,
    [reviewer, candidateId, field, decision, modelCode, catalogUnchanged],
  );
}

export async function approveResearchCandidateField(
  candidateId: number,
  field: string,
  reviewer: string,
) {
  const allowedColumns: Record<string, { expression: string }> = {
    brand: { expression: "($3::jsonb #>> '{}')::varchar(80)" },
    device_name: { expression: "($3::jsonb #>> '{}')::varchar(160)" },
    codename: { expression: "($3::jsonb #>> '{}')::varchar(120)" },
    release_date: { expression: "($3::jsonb #>> '{}')::date" },
    markets_regions: { expression: "ARRAY(SELECT jsonb_array_elements_text($3::jsonb))" },
    chipset: { expression: "($3::jsonb #>> '{}')::varchar(160)" },
    cpu_cores: { expression: "($3::jsonb #>> '{}')::smallint" },
    gpu: { expression: "($3::jsonb #>> '{}')::varchar(240)" },
    ram_options: { expression: "$3::jsonb" },
    storage_options: { expression: "$3::jsonb" },
    screen_resolution_px: { expression: "$3::jsonb" },
    ppi: { expression: "($3::jsonb #>> '{}')::numeric(7,2)" },
    android_versions_supported: { expression: "$3::jsonb" },
    build_ids_per_version: { expression: "$3::jsonb" },
    firmware_pda_version: { expression: "($3::jsonb #>> '{}')::varchar(120)" },
    security_patch_level: { expression: "($3::jsonb #>> '{}')::date" },
    sku_csc_region_code: { expression: "($3::jsonb #>> '{}')::varchar(80)" },
  };
  const column = allowedColumns[field];
  if (!column) throw new Error("This field is not eligible for candidate review.");

  const rows = await getDatabase().query(
    `SELECT c.model_code,c.source_url,c.source_date,
            f.candidate_value,f.extraction_note,f.review_status,
            NULLIF(to_jsonb(d)->$2::text,'null'::jsonb) AS current_value,
            coalesce(d.evidence_grade_per_field->>$2::text,'empty') AS current_grade
     FROM device_research_candidate_fields f
     JOIN device_research_candidates c ON c.id=f.candidate_id
     JOIN device_catalog d ON d.model_code=c.model_code
     WHERE f.candidate_id=$1::bigint AND f.field_name=$2::text
     LIMIT 1`,
    [candidateId, field],
  );
  const row = rows[0] as Record<string, unknown> | undefined;
  if (!row || row.review_status !== "pending") throw new Error("Candidate field is no longer pending review.");
  const rawValue = row.candidate_value;
  const validated = validateCandidateValue(field, rawValue);
  if (!validated.ok) throw new Error("Candidate value failed strict field validation.");
  const valueJson = JSON.stringify(validated.value);
  const currentValue = row.current_value;
  const canonical = (value: unknown): string => JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([left], [right]) => left.localeCompare(right)))
      : item,
  ) ?? "null";
  if (
    currentValue !== null &&
    canonical(currentValue) !== canonical(validated.value)
  ) {
    throw new Error("A different catalog value already exists. Resolve the conflict manually; no value was overwritten.");
  }
  const currentGrade = String(row.current_grade ?? "empty");
  if (
    currentValue !== null &&
    canonical(currentValue) === canonical(validated.value) &&
    ["verified", "derived"].includes(currentGrade)
  ) {
    await getDatabase().query(
      `UPDATE device_research_candidate_fields
       SET review_status='approved',reviewed_by=$3::text,reviewed_at=now()
       WHERE candidate_id=$1::bigint AND field_name=$2::text`,
      [candidateId, field, reviewer],
    );
    await finalizeCandidateReview(candidateId, field, String(row.model_code), reviewer, "approved", true);
    return true;
  }
  const sourceUrl = String(row.source_url ?? "");
  if (!isAllowedResearchUrl(sourceUrl)) throw new Error("Candidate source URL is outside the approved host allowlist.");
  const sourceDate = row.source_date ? new Date(row.source_date as string | Date).toISOString() : null;
  const note = String(row.extraction_note ?? "Reviewed candidate value.") +
    ` Accepted as candidate-grade by ${reviewer}; source is not manufacturer-verified.`;
  const sql = getDatabase();
  const updated = await sql.query(
    `WITH current AS MATERIALIZED (
       SELECT model_code,NULLIF(to_jsonb(d)->$2::text,'null'::jsonb) AS old_value,
              coalesce(d.evidence_grade_per_field->>$2::text,'empty') AS old_grade
       FROM device_catalog d
       WHERE d.model_code=$1::varchar(40)
       FOR UPDATE
     ), changed AS (
       UPDATE device_catalog d
       SET ${field}=${column.expression},
           field_evidence=jsonb_set(
             coalesce(d.field_evidence,'{}'::jsonb),ARRAY[$2::text],
             jsonb_build_object(
               'source_url',$4::text,'source_date',$5::timestamptz,
               'grade','candidate','note',$6::text
             ),true
           ),
           evidence_grade_per_field=jsonb_set(
             coalesce(d.evidence_grade_per_field,'{}'::jsonb),ARRAY[$2::text],
             to_jsonb('candidate'::text),true
           ),
           updated_at=now()
       FROM current
       WHERE d.model_code=current.model_code
         AND (current.old_value IS NULL OR current.old_value=$3::jsonb)
       RETURNING d.model_code
     ), history AS (
       INSERT INTO device_catalog_field_history(
         model_code,field_name,previous_value,new_value,previous_grade,new_grade,
         source_url,source_date,reviewer,action
       )
       SELECT current.model_code,$2::text,current.old_value,$3::jsonb,
              current.old_grade,'candidate',$4::text,$5::timestamptz,$7::text,
              'candidate_accepted'
       FROM current JOIN changed USING(model_code)
       RETURNING id
     )
     SELECT EXISTS(SELECT 1 FROM changed) AS applied`,
    [
      row.model_code,
      field,
      valueJson,
      sourceUrl,
      sourceDate,
      note.slice(0, 1000),
      reviewer,
    ],
  );
  if (!updated[0]?.applied) {
    throw new Error("Catalog value changed during review. Refresh the page and resolve the conflict.");
  }
  await sql.query(
    `UPDATE device_research_candidate_fields
     SET review_status='approved',reviewed_by=$3::text,reviewed_at=now()
     WHERE candidate_id=$1::bigint AND field_name=$2::text`,
    [candidateId, field, reviewer],
  );
  await finalizeCandidateReview(candidateId, field, String(row.model_code), reviewer, "approved", false);
  return true;
}

export async function rejectResearchCandidateField(
  candidateId: number,
  field: string,
  reviewer: string,
) {
  const rows = await getDatabase().query(
    `UPDATE device_research_candidate_fields f
     SET review_status='rejected',reviewed_by=$3::text,reviewed_at=now()
     FROM device_research_candidates c
     WHERE f.candidate_id=$1::bigint AND f.field_name=$2::text
       AND f.candidate_id=c.id AND f.review_status='pending'
     RETURNING c.model_code`,
    [candidateId, field, reviewer],
  );
  if (!rows.length) throw new Error("Candidate field is no longer pending review.");
  await finalizeCandidateReview(
    candidateId,
    field,
    String(rows[0].model_code),
    reviewer,
    "rejected",
    true,
  );
  return true;
}

export async function reviewDeviceSignalMatch(
  matchId: number,
  decision: "acknowledged" | "ignored",
  reviewer: string,
) {
  const rows = await getDatabase().query(
    `UPDATE device_catalog_signal_matches
     SET status=$2::varchar(20),reviewed_by=$3::text,reviewed_at=now(),
         review_note=CASE WHEN $2='acknowledged'
           THEN 'Admin reviewed signal consistency evidence; this is not identity proof.'
           ELSE 'Admin dismissed this signal consistency review.' END,
         updated_at=now()
     WHERE id=$1::bigint AND expires_at>now()
       AND status IN ('needs_review','corroborated','insufficient')
     RETURNING model_code`,
    [matchId, decision, reviewer],
  );
  if (!rows.length) throw new Error("Signal review item is no longer pending.");
  await getDatabase().query(
    `INSERT INTO admin_audit_events(actor_email,action,metadata)
     VALUES ($1::text,'device_signal_reviewed',
       jsonb_build_object('match_id',$2::bigint,'model_code',$3::text,'decision',$4::text))`,
    [reviewer, matchId, rows[0].model_code, decision],
  );
  return true;
}

export async function setDeviceResearchSourceEnabled(
  sourceKey: string,
  enabled: boolean,
  reviewer: string,
) {
  if (sourceKey !== SOURCE.key) throw new Error("Unknown research source.");
  const rows = await getDatabase().query(
    `UPDATE device_research_sources
     SET enabled=$2::boolean,
         source_status=CASE WHEN $2::boolean THEN 'active' ELSE source_status END,
         last_error=CASE WHEN $2::boolean THEN NULL ELSE 'Paused by administrator.' END,
         updated_at=now()
     WHERE source_key=$1::varchar(40)
       AND ($2::boolean=false OR (
         robots_allowed IS DISTINCT FROM false
         AND min_interval_seconds<=$3::smallint
       ))
     RETURNING source_key`,
    [sourceKey, enabled, MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS],
  );
  if (!rows.length) throw new Error("Source is blocked by robots policy or was not found.");
  await getDatabase().query(
    `INSERT INTO admin_audit_events(actor_email,action,metadata)
     VALUES ($1::text,'device_research_source_changed',
       jsonb_build_object('source_key',$2::text,'enabled',$3::boolean))`,
    [reviewer, sourceKey, enabled],
  );
  return true;
}
