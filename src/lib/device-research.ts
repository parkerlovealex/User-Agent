import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { getDatabase } from "./database";
import {
  fetchPublicUrl,
  robotsAllows,
  robotsCrawlDelaySeconds,
} from "./safe-remote-url";
import {
  allResearchSourcesPermanentlyBlocked,
  compareDeviceSignals,
  extractDeviceFacts,
  parseRetryAfter,
  researchCacheKey,
  retryDelaySeconds,
  sourceRequestRetryable,
  validateCandidateValue,
} from "./device-research-core.mjs";
import type { ResearchSourceKey } from "./device-research-adapters.mjs";
import {
  buildWikidataQuery,
  extractGsmaFacts,
  extractWikidataFacts,
  extractTechApiExactFacts,
  isAllowedResearchUrl,
  isAllowedTechApiUrl,
  isAllowedTechApiSourceUrl,
  isTechApiSearchPayload,
  techApiCollectionUrl,
} from "./device-research-adapters.mjs";

// Registry defaults mirror migrations 0012/0014/0020; live enable/disable remains database-controlled.
const RESEARCH_SOURCES = [
  {
    source_key: "wikipedia_en",
    enabled: true,
    version: "mediawiki-rest-v1-2026-12",
    adapter: "mediawiki_rest",
    hostname: "en.wikipedia.org",
    baseIntervalSeconds: 8,
    displayName: "English Wikipedia (secondary public reference)",
    robotsPaths: ["/w/rest.php/v1/search/page", "/w/rest.php/v1/page/"],
  },
  {
    source_key: "wikidata_wdqs",
    enabled: true,
    version: "wdqs-exact-model-number-p13351-v1",
    adapter: "wikidata_sparql",
    hostname: "query.wikidata.org",
    baseIntervalSeconds: 10,
    displayName: "Wikidata official Query Service (CC0 structured data)",
    robotsPaths: ["/sparql"],
  },
  {
    source_key: "gsmarena",
    enabled: true,
    version: "api-anything-pilot-compatible-tier1-v1",
    adapter: "api_anything_html",
    hostname: "www.gsmarena.com",
    baseIntervalSeconds: 15,
    displayName:
      "GSMArena (API-Anything pilot-compatible HTML operation; candidate only)",
    robotsPaths: [],
  },
  {
    source_key: "techapi",
    enabled: true,
    version: "techapi-static-json-cc-by-sa-v1-2026-12",
    adapter: "techapi_static_json",
    hostname: "gettechapi.github.io",
    baseIntervalSeconds: 5,
    displayName: "TechAPI (static smartphones, SoC and GPU data; CC-BY-SA 4.0)",
    robotsPaths: [],
  },
] as const satisfies readonly {
  source_key: ResearchSourceKey;
  [key: string]: unknown;
}[];

type ResearchSource = (typeof RESEARCH_SOURCES)[number];
const SOURCE_KEYS = new Set<string>(
  RESEARCH_SOURCES.filter((source) => source.enabled).map(
    (source) => source.source_key,
  ),
);
const CACHE_POSITIVE_DAYS = 30;
const CACHE_NEGATIVE_DAYS = 7;
const MAX_RESEARCH_BATCH = 3;
const MAX_SIGNAL_ROWS = 5_000;
const MAX_WORKER_MS = 42_000;
const MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS = 35;

type QueueItem = {
  model_code: string;
  attempt_count: number;
};

type QueueProcessingStatus = "completed" | "retrying" | "blocked";
type ResearchSourceAvailability = "active" | "paused" | "blocked" | "error" | "missing";
type ResearchSourceState = {
  source_key: string;
  availability: ResearchSourceAvailability;
};

type SourceReservation = {
  ok: boolean;
  waitMs: number;
  disabled: boolean;
  budgetExhausted: boolean;
};

type ResearchResult = {
  sourceKey: string;
  sourceUrl: string;
  sourceTitle: string;
  sourceDate: string | null;
  sourceLicense: string | null;
  contentHash: string;
  fields: Record<string, unknown>;
  notes: Record<string, string>;
  externalIds?: { gsmarenaId?: string | null };
};

class ResearchError extends Error {
  retryAfterSeconds: number;
  permanent: boolean;
  constructor(
    message: string,
    options: { retryAfterSeconds?: number; permanent?: boolean } = {},
  ) {
    super(message);
    this.name = "ResearchError";
    this.retryAfterSeconds = options.retryAfterSeconds ?? 0;
    this.permanent = options.permanent ?? false;
  }
}

function researchUserAgent() {
  const configured =
    process.env.DEVICE_RESEARCH_CONTACT_URL || process.env.NEXT_PUBLIC_SITE_URL || "";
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
      {
        permanent: true,
      },
    );
  }
  return `CPA-Smartlink-DeviceResearch/3.0 (${contact.origin}${contact.pathname})`;
}

function safeSourceHop(source: ResearchSource, url: URL, robotsPolicy?: string) {
  if (
    url.hostname.toLowerCase() !== source.hostname ||
    !isAllowedResearchUrl(url.href, source.source_key)
  ) {
    throw new ResearchError(
      "Research source redirected outside its fixed HTTPS host/path allowlist.",
      {
        permanent: true,
      },
    );
  }
  if (
    robotsPolicy !== undefined &&
    url.pathname !== "/robots.txt" &&
    !robotsAllows(robotsPolicy, url.pathname, "CPA-Smartlink-DeviceResearch")
  ) {
    throw new ResearchError(
      "A redirect target is disallowed by the source robots.txt policy.",
      {
        permanent: true,
      },
    );
  }
}

function parseJsonResponse(body: Buffer, contentType: string | null) {
  const normalized = contentType?.toLowerCase() ?? "";
  if (
    !normalized.includes("application/json") &&
    !normalized.includes("application/sparql-results+json")
  ) {
    throw new ResearchError(
      "The public source returned an unexpected JSON content type.",
      {
        permanent: true,
      },
    );
  }
  try {
    return JSON.parse(body.toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new ResearchError("The public source returned invalid JSON.");
  }
}

async function reserveSourceRequest(sourceKey: string): Promise<SourceReservation> {
  const sql = getDatabase();
  const rows = await sql.query(
    `UPDATE device_research_sources
     SET requests_today=CASE WHEN budget_reset_at<CURRENT_DATE THEN 1 ELSE requests_today+1 END,
         budget_reset_at=CURRENT_DATE,
         requests_this_hour=CASE WHEN hour_reset_at<date_trunc('hour',now()) THEN 1 ELSE requests_this_hour+1 END,
         hour_reset_at=CASE WHEN hour_reset_at<date_trunc('hour',now()) THEN date_trunc('hour',now()) ELSE hour_reset_at END,
         last_request_at=now(),
         updated_at=now()
     WHERE source_key=$1::varchar(40)
       AND enabled=true
       AND source_status='active'
       AND (blocked_until IS NULL OR blocked_until<=now())
       AND (CASE WHEN budget_reset_at<CURRENT_DATE THEN 0 ELSE requests_today END)<daily_budget
       AND (CASE WHEN hour_reset_at<date_trunc('hour',now()) THEN 0 ELSE requests_this_hour END)<hourly_budget
       AND (last_request_at IS NULL OR last_request_at<=now()-make_interval(secs=>min_interval_seconds))
     RETURNING min_interval_seconds`,
    [sourceKey],
  );
  if (rows.length)
    return { ok: true, waitMs: 0, disabled: false, budgetExhausted: false };

  const state = (await sql.query(
    `SELECT enabled,source_status,blocked_until,requests_today,daily_budget,budget_reset_at,
            last_request_at,min_interval_seconds,hourly_budget,requests_this_hour,hour_reset_at
     FROM device_research_sources WHERE source_key=$1::varchar(40)`,
    [sourceKey],
  )) as Array<{
    enabled: boolean;
    source_status: string;
    blocked_until: Date | string | null;
    requests_today: number;
    daily_budget: number;
    budget_reset_at: Date | string;
    last_request_at: Date | string | null;
    min_interval_seconds: number;
    hourly_budget: number;
    requests_this_hour: number;
    hour_reset_at: Date | string;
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
  const resetDate =
    row.budget_reset_at instanceof Date
      ? row.budget_reset_at.toISOString().slice(0, 10)
      : String(row.budget_reset_at).slice(0, 10);
  const budgetUsed =
    resetDate < new Date().toISOString().slice(0, 10) ? 0 : Number(row.requests_today);
  if (budgetUsed >= Number(row.daily_budget)) {
    return { ok: false, waitMs: 86_400_000, disabled: false, budgetExhausted: true };
  }
  const hourReset = new Date(row.hour_reset_at).getTime();
  const currentHour = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  const hourlyUsed = hourReset < currentHour ? 0 : Number(row.requests_this_hour);
  if (hourlyUsed >= Number(row.hourly_budget)) {
    return {
      ok: false,
      waitMs: currentHour + 3_600_000 - Date.now(),
      disabled: false,
      budgetExhausted: false,
    };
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
    const nextAt =
      new Date(row.last_request_at).getTime() + Number(row.min_interval_seconds) * 1000;
    return {
      ok: false,
      waitMs: Math.max(0, nextAt - Date.now()),
      disabled: false,
      budgetExhausted: false,
    };
  }
  return { ok: false, waitMs: 0, disabled: false, budgetExhausted: false };
}

async function waitAndReserve(source: ResearchSource, startedAt: number) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const reservation = await reserveSourceRequest(source.source_key);
    if (reservation.ok) return;
    if (reservation.disabled) {
      throw new ResearchError(
        `The ${source.displayName} source is paused or blocked.`,
        {
          permanent: true,
        },
      );
    }
    if (reservation.budgetExhausted) {
      throw new ResearchError(
        `The ${source.displayName} daily request budget is exhausted.`,
        {
          retryAfterSeconds: 86_400,
        },
      );
    }
    if (
      reservation.waitMs > 0 &&
      reservation.waitMs <= MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS * 1000 &&
      Date.now() - startedAt + reservation.waitMs < MAX_WORKER_MS - 5_000
    ) {
      await sleep(reservation.waitMs + 100);
      continue;
    }
    throw new ResearchError(
      `The ${source.displayName} rate-limit slot is not yet available.`,
      {
        retryAfterSeconds: Math.max(8, Math.ceil(reservation.waitMs / 1000)),
      },
    );
  }
  throw new ResearchError(
    `The ${source.displayName} request slot was claimed by another worker.`,
    {
      retryAfterSeconds: 60,
    },
  );
}

async function fetchSourceUrl(
  source: ResearchSource,
  url: string,
  startedAt: number,
  options: { allowNotFound?: boolean; robotsPolicy?: string; accept?: string } = {},
) {
  let requestUrl: URL;
  try {
    requestUrl = new URL(url);
  } catch {
    throw new ResearchError("Research URL is invalid.", { permanent: true });
  }
  if (
    requestUrl.hostname.toLowerCase() !== source.hostname ||
    !isAllowedResearchUrl(url, source.source_key)
  ) {
    throw new ResearchError("Research URL is outside the fixed source allowlist.", {
      permanent: true,
    });
  }
  const userAgent = researchUserAgent();
  await waitAndReserve(source, startedAt);
  const result = await fetchPublicUrl(url, {
    maxRedirects: 2,
    maxBytes: 512 * 1024,
    maxTotalDurationMs: 5_000,
    userAgent,
    accept: options.accept,
    beforeHop: async (hop) => safeSourceHop(source, hop, options.robotsPolicy),
  });
  if (sourceRequestRetryable(result.status)) {
    const retryAfter = parseRetryAfter(result.retryAfter);
    throw new ResearchError(`${source.displayName} returned HTTP ${result.status}.`, {
      retryAfterSeconds: retryAfter || (result.status === 429 ? 1_800 : 300),
    });
  }
  if (
    (result.status === 401 || result.status === 403) &&
    !url.endsWith("/robots.txt")
  ) {
    throw new ResearchError(
      `${source.displayName} refused the research request (HTTP ${result.status}).`,
      {
        permanent: true,
      },
    );
  }
  if (
    options.allowNotFound &&
    (result.status === 404 ||
      result.status === 410 ||
      result.status === 401 ||
      result.status === 403)
  ) {
    return result;
  }
  if (options.allowNotFound && (result.status === 404 || result.status === 410))
    return result;
  if (result.status < 200 || result.status >= 300) {
    throw new ResearchError(`${source.displayName} returned HTTP ${result.status}.`, {
      retryAfterSeconds: 300,
    });
  }
  if (!isAllowedResearchUrl(result.finalUrl, source.source_key)) {
    throw new ResearchError("The final source URL is not allowlisted.", {
      permanent: true,
    });
  }
  return result;
}

async function ensureRobotsPolicy(
  source: ResearchSource,
  paths: string[],
  startedAt: number,
): Promise<string> {
  const sql = getDatabase();
  const rows = (await sql.query(
    `SELECT robots_checked_at,robots_allowed,robots_policy_text
     FROM device_research_sources WHERE source_key=$1::varchar(40)`,
    [source.source_key],
  )) as Array<{
    robots_checked_at: Date | string | null;
    robots_allowed: boolean | null;
    robots_policy_text: string | null;
  }>;
  const row = rows[0];
  const checkedAt = row?.robots_checked_at
    ? new Date(row.robots_checked_at).getTime()
    : 0;
  let policy =
    typeof row?.robots_policy_text === "string" ? row.robots_policy_text : "";
  if (row?.robots_allowed === true && Date.now() - checkedAt < 24 * 60 * 60 * 1000) {
    if (
      paths.every((path) => robotsAllows(policy, path, "CPA-Smartlink-DeviceResearch"))
    ) {
      return policy;
    }
    await sql.query(
      `UPDATE device_research_sources
       SET robots_allowed=false,enabled=false,source_status='blocked',
           last_error=$2::varchar(500),updated_at=now()
       WHERE source_key=$1::varchar(40)`,
      [source.source_key, "robots.txt disallows one or more required research paths."],
    );
    throw new ResearchError(
      "robots.txt disallows a required research path; source disabled.",
      {
        permanent: true,
      },
    );
  }
  if (row?.robots_allowed === false && Date.now() - checkedAt < 24 * 60 * 60 * 1000) {
    throw new ResearchError(
      "robots.txt disallows the research path; source remains blocked.",
      {
        permanent: true,
      },
    );
  }

  const robots = await fetchSourceUrl(
    source,
    `https://${source.hostname}/robots.txt`,
    startedAt,
    { allowNotFound: true, accept: "text/plain" },
  );
  let allowed: boolean;
  let crawlDelay = 0;
  if (robots.status === 404 || robots.status === 410) {
    policy = "";
    allowed = true;
  } else if (robots.status === 401 || robots.status === 403) {
    policy = "";
    allowed = false;
  } else if (
    robots.status >= 200 &&
    robots.status < 300 &&
    robots.contentType?.toLowerCase().includes("text/plain")
  ) {
    policy = robots.body.toString("utf8");
    if (policy.length > 128 * 1024) {
      throw new ResearchError(
        "robots.txt exceeded the policy-size limit; source paused.",
        {
          retryAfterSeconds: 3_600,
        },
      );
    }
    allowed = paths.every((path) =>
      robotsAllows(policy, path, "CPA-Smartlink-DeviceResearch"),
    );
    crawlDelay = robotsCrawlDelaySeconds(policy, "CPA-Smartlink-DeviceResearch");
  } else {
    throw new ResearchError(
      "robots.txt policy could not be verified; no research request was sent.",
      {
        retryAfterSeconds: 3_600,
      },
    );
  }
  if (crawlDelay > MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS) allowed = false;
  await sql.query(
    `UPDATE device_research_sources
     SET robots_checked_at=now(),robots_allowed=$2::boolean,robots_policy_text=$3::text,
         min_interval_seconds=greatest(min_interval_seconds,$4::smallint),
         source_status=CASE WHEN $2::boolean THEN 'active' ELSE 'blocked' END,
         enabled=CASE WHEN $2::boolean THEN enabled ELSE false END,
         last_error=CASE WHEN $2::boolean THEN NULL ELSE $5::varchar(500) END,
         updated_at=now()
     WHERE source_key=$1::varchar(40)`,
    [
      source.source_key,
      allowed,
      policy,
      crawlDelay,
      crawlDelay > MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS
        ? "robots.txt Crawl-delay exceeds the bounded worker window."
        : "robots.txt disallows a required research path.",
    ],
  );
  if (!allowed) {
    throw new ResearchError(
      crawlDelay > MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS
        ? "robots.txt Crawl-delay exceeds the bounded worker window; source paused."
        : "robots.txt disallows a required research path; source disabled.",
      { permanent: true },
    );
  }
  return policy;
}

function pageSourceUrl(key: string) {
  if (
    typeof key !== "string" ||
    key.length < 1 ||
    key.length > 200 ||
    !/^[A-Za-z0-9_().,' -]+$/.test(key) ||
    key.includes("..")
  ) {
    throw new ResearchError("The public search result returned an invalid page key.", {
      permanent: true,
    });
  }
  const slug = encodeURIComponent(key.replace(/ /g, "_"));
  const url = `https://en.wikipedia.org/wiki/${slug}`;
  if (!isAllowedResearchUrl(url)) {
    throw new ResearchError(
      "The public search result returned a non-allowlisted page URL.",
      {
        permanent: true,
      },
    );
  }
  return url;
}

async function researchWikipediaModel(
  source: ResearchSource,
  modelCode: string,
  startedAt: number,
): Promise<{
  result: ResearchResult | null;
  etag: string | null;
  lastModified: string | null;
}> {
  const robotsPolicy = await ensureRobotsPolicy(
    source,
    source.robotsPaths.slice(),
    startedAt,
  );
  const searchUrl = new URL("https://en.wikipedia.org/w/rest.php/v1/search/page");
  searchUrl.searchParams.set("q", modelCode);
  searchUrl.searchParams.set("limit", "5");
  const searchResponse = await fetchSourceUrl(source, searchUrl.href, startedAt, {
    robotsPolicy,
  });
  const search = parseJsonResponse(searchResponse.body, searchResponse.contentType);
  const pages = Array.isArray(search.pages)
    ? (search.pages as Array<Record<string, unknown>>)
    : [];
  const match = pages.find((page) => exactMatchForPage(page, modelCode));
  if (!match || typeof match.key !== "string" || typeof match.title !== "string") {
    return {
      result: null,
      etag: searchResponse.etag,
      lastModified: searchResponse.lastModified,
    };
  }

  const sourceUrl = pageSourceUrl(match.key);
  const pageKey = encodeURIComponent(String(match.key).replace(/ /g, "_"));
  const pageApiUrl = `https://en.wikipedia.org/w/rest.php/v1/page/${pageKey}`;
  const pageResponse = await fetchSourceUrl(source, pageApiUrl, startedAt, {
    robotsPolicy,
  });
  const page = parseJsonResponse(pageResponse.body, pageResponse.contentType);
  const wikitext = typeof page.source === "string" ? page.source : "";
  if (
    !wikitext ||
    !new RegExp(
      `(^|[^A-Z0-9])${modelCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^A-Z0-9])`,
      "i",
    ).test(`${String(page.title ?? match.title)}\n${wikitext}`)
  ) {
    return {
      result: null,
      etag: pageResponse.etag,
      lastModified: pageResponse.lastModified,
    };
  }
  const title = typeof page.title === "string" ? page.title : String(match.title);
  const facts = extractDeviceFacts(title, wikitext, modelCode);
  if (!facts.matched || !Object.keys(facts.fields).length) {
    return {
      result: null,
      etag: pageResponse.etag,
      lastModified: pageResponse.lastModified,
    };
  }
  const latest =
    page.latest && typeof page.latest === "object"
      ? (page.latest as Record<string, unknown>)
      : {};
  const sourceDate =
    typeof latest.timestamp === "string" && !Number.isNaN(Date.parse(latest.timestamp))
      ? new Date(latest.timestamp).toISOString()
      : null;
  const license =
    page.license && typeof page.license === "object"
      ? (page.license as Record<string, unknown>).title
      : null;
  const contentHash = createHash("sha256").update(wikitext).digest("hex");
  return {
    result: {
      sourceKey: source.source_key,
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
  const excerpt =
    typeof page.excerpt === "string" ? page.excerpt.replace(/<[^>]*>/g, " ") : "";
  return (
    /(^|[^A-Z0-9])/i.test(modelCode) &&
    new RegExp(
      `(^|[^A-Z0-9])${modelCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^A-Z0-9])`,
      "i",
    ).test(`${title}\n${excerpt}`)
  );
}

async function researchWikidataModel(
  source: ResearchSource,
  modelCode: string,
  startedAt: number,
): Promise<{
  result: ResearchResult | null;
  etag: string | null;
  lastModified: string | null;
}> {
  const robotsPolicy = await ensureRobotsPolicy(source, ["/sparql"], startedAt);
  const queryUrl = new URL("https://query.wikidata.org/sparql");
  queryUrl.searchParams.set("query", buildWikidataQuery(modelCode));
  queryUrl.searchParams.set("format", "json");
  const response = await fetchSourceUrl(source, queryUrl.href, startedAt, {
    robotsPolicy,
    accept: "application/sparql-results+json",
  });
  const payload = parseJsonResponse(response.body, response.contentType);
  const facts = extractWikidataFacts(modelCode, payload);
  if (!facts.matched || !facts.entityId) {
    return { result: null, etag: response.etag, lastModified: response.lastModified };
  }
  return {
    result: {
      sourceKey: source.source_key,
      sourceUrl: `https://www.wikidata.org/wiki/${facts.entityId}`,
      sourceTitle: facts.sourceTitle ?? `Wikidata ${facts.entityId}`,
      sourceDate: facts.sourceDate,
      sourceLicense: "CC0 1.0 (Wikidata structured data)",
      contentHash: createHash("sha256").update(response.body).digest("hex"),
      fields: facts.fields,
      notes: facts.notes,
      externalIds: { gsmarenaId: facts.gsmarenaId },
    },
    etag: response.etag,
    lastModified: response.lastModified,
  };
}

async function researchGsmaModel(
  source: ResearchSource,
  modelCode: string,
  startedAt: number,
): Promise<{
  result: ResearchResult | null;
  etag: string | null;
  lastModified: string | null;
}> {
  const targets = await getDatabase().query(
    `SELECT source_locator
     FROM device_research_source_targets
     WHERE model_code=$1::varchar(40) AND source_key='gsmarena'
     LIMIT 1`,
    [modelCode],
  );
  const locator =
    typeof targets[0]?.source_locator === "string" ? targets[0].source_locator : "";
  if (!/^model-[1-9]\d{0,9}$/.test(locator)) {
    return { result: null, etag: null, lastModified: null };
  }
  const pageUrl = `https://www.gsmarena.com/${locator}.php`;
  const pathname = new URL(pageUrl).pathname;
  const robotsPolicy = await ensureRobotsPolicy(source, [pathname], startedAt);
  const response = await fetchSourceUrl(source, pageUrl, startedAt, {
    robotsPolicy,
    accept: "text/html,application/xhtml+xml",
    allowNotFound: true,
  });
  if (response.status === 404 || response.status === 410) {
    return { result: null, etag: response.etag, lastModified: response.lastModified };
  }
  if (!response.contentType?.toLowerCase().includes("text/html")) {
    throw new ResearchError("GSMArena returned a non-HTML device response.", {
      permanent: true,
    });
  }
  const html = response.body.toString("utf8");
  if (/\bterminated\b/i.test(html.slice(0, 4_096))) {
    throw new ResearchError(
      "GSMArena terminated the request; source cooling-off applied.",
      {
        retryAfterSeconds: 86_400,
      },
    );
  }
  const facts = extractGsmaFacts(html, modelCode);
  if (!facts.matched || !Object.keys(facts.fields).length) {
    return { result: null, etag: response.etag, lastModified: response.lastModified };
  }
  const sourceDate =
    response.lastModified && !Number.isNaN(Date.parse(response.lastModified))
      ? new Date(response.lastModified).toISOString()
      : null;
  return {
    result: {
      sourceKey: source.source_key,
      sourceUrl: response.finalUrl,
      sourceTitle: facts.sourceTitle ?? `GSMArena specifications for ${modelCode}`,
      sourceDate,
      sourceLicense: null,
      contentHash: createHash("sha256").update(response.body).digest("hex"),
      fields: facts.fields,
      notes: facts.notes,
    },
    etag: response.etag,
    lastModified: response.lastModified,
  };
}

async function fetchTechApiCollection(
  source: ResearchSource,
  collection: "smartphones" | "socs" | "gpus" | "device-catalog",
  startedAt: number,
): Promise<Record<string, unknown>> {
  const sql = getDatabase();
  const cachedRows = (await sql.query(
    `SELECT payload,expires_at
     FROM techapi_collection_cache
     WHERE collection=$1::varchar(24)
     LIMIT 1`,
    [collection],
  )) as Array<{ payload: Record<string, unknown>; expires_at: Date | string }>;
  const cached = cachedRows[0];
  const fresh = cached && new Date(cached.expires_at).getTime() > Date.now();
  if (fresh && isTechApiSearchPayload(cached.payload)) return cached.payload;

  try {
    const url = techApiCollectionUrl(collection);
    if (!isAllowedTechApiUrl(url)) {
      throw new ResearchError("TechAPI URL failed the fixed-host allowlist.", {
        permanent: true,
      });
    }
    await waitAndReserve(source, startedAt);
    const response = await fetchPublicUrl(url, {
      maxRedirects: 0,
      maxBytes: 12 * 1024 * 1024,
      maxTotalDurationMs: 5_000,
      userAgent:
        "CPA-Smartlink-DeviceResearch/3.0 (TechAPI static JSON; https://github.com/GetTechAPI/TechAPI)",
      accept: "application/json",
      beforeHop: async (hop) => {
        if (!isAllowedTechApiUrl(hop.href)) {
          throw new ResearchError(
            "TechAPI redirect or request target rejected; only the fixed gettechapi.github.io JSON path is allowed.",
            { permanent: true },
          );
        }
      },
    });
    if (response.status === 429 || response.status >= 500 || response.status === 408) {
      const retry = parseRetryAfter(response.retryAfter);
      throw new ResearchError(
        `TechAPI returned HTTP ${response.status}; cached data was not replaced.`,
        {
          retryAfterSeconds: retry || (response.status === 429 ? 3600 : 300),
        },
      );
    }
    if (response.status < 200 || response.status >= 300) {
      throw new ResearchError(`TechAPI returned HTTP ${response.status}.`, {
        permanent: true,
      });
    }
    if (!isAllowedTechApiUrl(response.finalUrl)) {
      throw new ResearchError("TechAPI final URL/host failed validation.", {
        permanent: true,
      });
    }
    if (!response.contentType?.toLowerCase().includes("application/json")) {
      throw new ResearchError("TechAPI returned an unexpected content type.", {
        permanent: true,
      });
    }
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(response.body.toString("utf8")) as Record<string, unknown>;
    } catch {
      throw new ResearchError("TechAPI returned invalid JSON.");
    }
    if (!isTechApiSearchPayload(payload)) {
      throw new ResearchError(
        "TechAPI search JSON did not match the expected fields/rows schema.",
        { permanent: true },
      );
    }
    const digest = createHash("sha256").update(response.body).digest("hex");
    await sql.query(
      `INSERT INTO techapi_collection_cache(collection,payload,content_hash,fetched_at,expires_at)
       VALUES ($1::varchar(24),$2::jsonb,$3::char(64),now(),now()+interval '30 days')
       ON CONFLICT(collection) DO UPDATE SET
         payload=EXCLUDED.payload,content_hash=EXCLUDED.content_hash,
         fetched_at=now(),expires_at=EXCLUDED.expires_at`,
      [collection, JSON.stringify(payload), digest],
    );
    await sql.query(
      `UPDATE device_research_sources SET last_success_at=now(),last_error=NULL,source_status='active',updated_at=now()
       WHERE source_key='techapi'`,
    );
    return payload;
  } catch (error) {
    const retryAfterSeconds =
      error instanceof ResearchError
        ? error.retryAfterSeconds
        : error instanceof Error
          ? 300
          : 300;
    const errorMessage = String(
      error instanceof Error ? error.message : "TechAPI fetch unavailable",
    ).slice(0, 500);
    await sql.query(
      `UPDATE device_research_sources
       SET blocked_until=CASE WHEN $1::integer>0 THEN
             greatest(coalesce(blocked_until,now()),now()+make_interval(secs=>least($1::integer,86400)))
           ELSE blocked_until END,
           last_error=$2::varchar(500),updated_at=now()
       WHERE source_key='techapi'`,
      [retryAfterSeconds, errorMessage],
    );
    if (cached && isTechApiSearchPayload(cached.payload)) return cached.payload;
    throw error;
  }
}

async function researchTechApiModel(
  source: ResearchSource,
  modelCode: string,
  startedAt: number,
): Promise<{
  result: ResearchResult | null;
  etag: string | null;
  lastModified: string | null;
}> {
  // Collections are cached independently for 30 days; never follow URLs supplied inside upstream JSON.
  const identities = await fetchTechApiCollection(source, "device-catalog", startedAt);
  const smartphones = await fetchTechApiCollection(source, "smartphones", startedAt);
  const socs = await fetchTechApiCollection(source, "socs", startedAt);
  const gpus = await fetchTechApiCollection(source, "gpus", startedAt);
  const facts = extractTechApiExactFacts(
    modelCode,
    smartphones,
    socs,
    gpus,
    identities,
  );
  if (!facts.matched || !Object.keys(facts.fields).length) {
    return { result: null, etag: null, lastModified: null };
  }
  const sourceUrl =
    facts.sourceUrl && isAllowedTechApiSourceUrl(facts.sourceUrl)
      ? facts.sourceUrl
      : techApiCollectionUrl("smartphones");
  return {
    result: {
      sourceKey: source.source_key,
      sourceUrl,
      sourceTitle: facts.sourceTitle ?? `TechAPI exact smartphone variant ${modelCode}`,
      sourceDate:
        facts.sourceDate && !Number.isNaN(Date.parse(facts.sourceDate))
          ? new Date(facts.sourceDate).toISOString()
          : null,
      sourceLicense: "CC-BY-SA 4.0",
      contentHash: createHash("sha256")
        .update(JSON.stringify({ modelCode, fields: facts.fields }))
        .digest("hex"),
      fields: facts.fields,
      notes: facts.notes,
    },
    etag: null,
    lastModified: null,
  };
}

async function researchSourceModel(
  source: ResearchSource,
  modelCode: string,
  startedAt: number,
) {
  if (source.adapter === "mediawiki_rest") {
    return researchWikipediaModel(source, modelCode, startedAt);
  }
  if (source.adapter === "wikidata_sparql") {
    return researchWikidataModel(source, modelCode, startedAt);
  }
  if (source.adapter === "api_anything_html") {
    return researchGsmaModel(source, modelCode, startedAt);
  }
  if (source.adapter === "techapi_static_json") {
    return researchTechApiModel(source, modelCode, startedAt);
  }
  throw new ResearchError("Unknown research adapter.", { permanent: true });
}

async function writeCandidate(modelCode: string, result: ResearchResult) {
  if (
    !isAllowedResearchUrl(result.sourceUrl) &&
    !(result.sourceKey === "techapi" && isAllowedTechApiSourceUrl(result.sourceUrl))
  ) {
    throw new ResearchError("Candidate source URL failed the host allowlist.", {
      permanent: true,
    });
  }
  let validatedFields = Object.entries(result.fields)
    .map(([field, value]) => ({ field, checked: validateCandidateValue(field, value) }))
    .filter((entry) => entry.checked.ok);
  const sql = getDatabase();
  if (result.sourceKey === "techapi") {
    const current = (await sql.query(
      `SELECT to_jsonb(d) AS record FROM device_catalog d WHERE model_code=$1::varchar(40) LIMIT 1`,
      [modelCode],
    )) as Array<{ record: Record<string, unknown> }>;
    const record = current[0]?.record ?? {};
    validatedFields = validatedFields.filter(({ field }) => {
      const value = record[field];
      const gradeMap = record.evidence_grade_per_field;
      const grade =
        gradeMap && typeof gradeMap === "object"
          ? (gradeMap as Record<string, unknown>)[field]
          : null;
      return (value === null || value === undefined) && grade !== "verified";
    });
  }
  if (!validatedFields.length) return false;
  const sourceNote =
    result.sourceKey === "techapi"
      ? "Exact model-code variant matched in TechAPI smartphone collection. Data is CC-BY-SA 4.0; candidate-grade only and requires human review. Attribution: https://github.com/GetTechAPI/TechAPI."
      : result.sourceKey === "gsmarena"
        ? "Exact model code matched in GSMArena's models row. Values are secondary-source candidates only; GSMArena does not prove observed UA or firmware identity."
        : result.sourceKey === "wikidata_wdqs"
          ? "Exact Wikidata model-number property P13351 matched. Structured data is CC0; values remain candidate-grade and require human review."
          : "Exact model-code token found in the Wikipedia page source. Only explicit infobox labels were parsed; human review required.";
  const inserted = await sql.query(
    `INSERT INTO device_research_candidates(
       model_code,source_key,source_url,source_title,source_date,source_license,
       source_content_hash,extraction_note,status,grade
     ) VALUES (
       $1::varchar(40),$2::varchar(40),$3::text,$4::varchar(240),$5::timestamptz,
       $6::varchar(160),$7::char(64),$8::varchar(1000),'pending','candidate'
     )
     ON CONFLICT(model_code,source_key,source_content_hash) DO NOTHING
     RETURNING id`,
    [
      modelCode,
      result.sourceKey,
      result.sourceUrl.slice(0, 2_048),
      result.sourceTitle.slice(0, 240),
      result.sourceDate,
      result.sourceLicense?.slice(0, 160) ?? null,
      result.contentHash,
      `${sourceNote} No field is automatically promoted to verified.`,
    ],
  );
  let candidateId = inserted[0]?.id as number | undefined;
  if (!candidateId) {
    const existing = await sql.query(
      `SELECT id FROM device_research_candidates
       WHERE model_code=$1::varchar(40) AND source_key=$2::varchar(40)
         AND source_content_hash=$3::char(64) LIMIT 1`,
      [modelCode, result.sourceKey, result.contentHash],
    );
    candidateId = existing[0]?.id as number | undefined;
  }
  if (!candidateId) return false;

  for (const entry of validatedFields) {
    await sql.query(
      `INSERT INTO device_research_candidate_fields(
         candidate_id,field_name,candidate_value,extraction_note,grade
       ) VALUES ($1::bigint,$2::varchar(80),$3::jsonb,$4::varchar(1000),'candidate')
       ON CONFLICT(candidate_id,field_name) DO NOTHING`,
      [
        candidateId,
        entry.field,
        JSON.stringify(entry.checked.value),
        result.notes[entry.field] ??
          "Candidate extracted from a public source; manual review required.",
      ],
    );
  }
  return true;
}

async function saveResearchCache(
  modelCode: string,
  source: ResearchSource,
  result: ResearchResult | null,
  etag: string | null,
  lastModified: string | null,
) {
  const key = researchCacheKey(modelCode, source.source_key, source.version);
  const payload = result
    ? {
        source_url: result.sourceUrl,
        source_title: result.sourceTitle,
        source_date: result.sourceDate,
        source_license: result.sourceLicense,
        content_hash: result.contentHash,
        fields: result.fields,
        notes: result.notes,
        external_ids: result.externalIds ?? {},
      }
    : { reason: "No exact model-code match with extractable labelled device facts." };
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
    [
      key,
      modelCode,
      source.source_key,
      source.version,
      etag,
      lastModified,
      JSON.stringify(payload),
      !result,
    ],
  );
}

async function cachedResearch(
  modelCode: string,
  source: ResearchSource,
): Promise<ResearchResult | null | undefined> {
  const key = researchCacheKey(modelCode, source.source_key, source.version);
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
    !payload.fields ||
    typeof payload.fields !== "object" ||
    !(
      isAllowedResearchUrl(payload.source_url) ||
      (source.source_key === "techapi" && isAllowedTechApiSourceUrl(payload.source_url))
    )
  ) {
    return undefined;
  }
  const externalIds =
    payload.external_ids && typeof payload.external_ids === "object"
      ? (payload.external_ids as Record<string, unknown>)
      : {};
  return {
    sourceKey: source.source_key,
    sourceUrl: payload.source_url,
    sourceTitle: payload.source_title,
    sourceDate: typeof payload.source_date === "string" ? payload.source_date : null,
    sourceLicense:
      typeof payload.source_license === "string" ? payload.source_license : null,
    contentHash: payload.content_hash,
    fields: payload.fields as Record<string, unknown>,
    notes:
      payload.notes && typeof payload.notes === "object"
        ? (payload.notes as Record<string, string>)
        : {},
    externalIds: {
      gsmarenaId:
        typeof externalIds.gsmarenaId === "string" ? externalIds.gsmarenaId : null,
    },
  };
}

async function persistGsmaArenaTarget(modelCode: string, result: ResearchResult) {
  const gsmarenaId = result.externalIds?.gsmarenaId;
  if (!/^[1-9]\d{0,9}$/.test(String(gsmarenaId ?? ""))) return;
  const locator = `model-${gsmarenaId}`;
  await getDatabase().query(
    `INSERT INTO device_research_source_targets(
       model_code,source_key,source_locator,source_url,source_date,grade
     ) VALUES (
       $1::varchar(40),'gsmarena',$2::varchar(240),$3::text,$4::timestamptz,'candidate'
     )
     ON CONFLICT DO NOTHING`,
    [modelCode, locator, result.sourceUrl, result.sourceDate],
  );
}

async function completeQueue(
  modelCode: string,
  sourceStatus: QueueProcessingStatus,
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
    [
      modelCode,
      sourceStatus,
      delaySeconds,
      error.slice(0, 500),
      "multi_source",
      resultNote.slice(0, 500),
    ],
  );
}

async function markSourceFailure(error: ResearchError, sourceKey: string) {
  if (error.permanent) {
    await getDatabase().query(
      `UPDATE device_research_sources
       SET source_status='blocked',enabled=false,last_error=$2::varchar(500),updated_at=now()
       WHERE source_key=$1::varchar(40)`,
      [sourceKey, error.message.slice(0, 500)],
    );
  } else if (error.retryAfterSeconds > 0) {
    await getDatabase().query(
      `UPDATE device_research_sources
       SET blocked_until=greatest(coalesce(blocked_until,now()),
           now()+make_interval(secs=>$2::integer)),
           last_error=$3::varchar(500),updated_at=now()
       WHERE source_key=$1::varchar(40)`,
      [
        sourceKey,
        Math.min(86_400, error.retryAfterSeconds),
        error.message.slice(0, 500),
      ],
    );
  }
}

async function processSourceForModel(
  item: QueueItem,
  source: ResearchSource,
  startedAt: number,
  counts: { cacheHits: number; candidates: number },
) {
  const sourceState = (await getDatabase().query(
    `SELECT enabled,source_status FROM device_research_sources
     WHERE source_key=$1::varchar(40)`,
    [source.source_key],
  )) as Array<{ enabled: boolean; source_status: "active" | "blocked" | "error" }>;
  const state = sourceState[0];
  if (!state) {
    return {
      skipped: true,
      matched: false,
      availability: "missing" as const,
      note: `${source.displayName}: source configuration is missing.`,
    };
  }
  if (state.source_status === "blocked") {
    return {
      skipped: true,
      matched: false,
      availability: "blocked" as const,
      note: `${source.displayName}: permanently blocked; administrator action required.`,
    };
  }
  if (!state.enabled) {
    return {
      skipped: true,
      matched: false,
      availability: "paused" as const,
      note: `${source.displayName}: paused by administrator.`,
    };
  }
  if (state.source_status !== "active") {
    return {
      skipped: true,
      matched: false,
      availability: "error" as const,
      note: `${source.displayName}: source is in an error state.`,
    };
  }

  const cache = await cachedResearch(item.model_code, source);
  let result: ResearchResult | null;
  if (cache !== undefined) {
    counts.cacheHits++;
    result = cache;
  } else {
    const researched = await researchSourceModel(source, item.model_code, startedAt);
    result = researched.result;
    await saveResearchCache(
      item.model_code,
      source,
      result,
      researched.etag,
      researched.lastModified,
    );
  }
  if (result) {
    if (source.source_key === "wikidata_wdqs") {
      await persistGsmaArenaTarget(item.model_code, result);
    }
    const candidateSaved = await writeCandidate(item.model_code, result);
    if (candidateSaved) counts.candidates++;
    return {
      skipped: false,
      matched: true,
      availability: "active" as const,
      note: `${source.displayName}: exact model match; candidate fields ${candidateSaved ? "stored for review" : "already stored or no field passed validation"}.`,
    };
  }
  return {
    skipped: false,
    matched: false,
    availability: "active" as const,
    note: `${source.displayName}: no exact model match or no explicit supported fields; catalog values remain empty.`,
  };
}

async function processQueueItem(
  item: QueueItem,
  startedAt: number,
  counts: { cacheHits: number; candidates: number },
): Promise<QueueProcessingStatus> {
  const notes: string[] = [];
  const sourceStates: ResearchSourceState[] = [];
  let retryAfterSeconds = 0;
  let activeSources = 0;
  let matchedSources = 0;
  for (const source of RESEARCH_SOURCES) {
    if (Date.now() - startedAt > MAX_WORKER_MS - 5_000) {
      retryAfterSeconds = Math.max(retryAfterSeconds, 60);
      notes.push("Worker time budget reached; remaining source lookups deferred.");
      break;
    }
    try {
      const outcome = await processSourceForModel(item, source, startedAt, counts);
      sourceStates.push({
        source_key: source.source_key,
        availability: outcome.availability,
      });
      if (!outcome.skipped) activeSources++;
      if (outcome.matched) matchedSources++;
      notes.push(outcome.note);
    } catch (caught) {
      const error =
        caught instanceof ResearchError
          ? caught
          : new ResearchError(`${source.displayName} request failed; retry scheduled.`);
      await markSourceFailure(error, source.source_key);
      sourceStates.push({
        source_key: source.source_key,
        availability: error.permanent ? "blocked" : "error",
      });
      if (!error.permanent) {
        retryAfterSeconds = Math.max(
          retryAfterSeconds,
          retryDelaySeconds(item.attempt_count, error.retryAfterSeconds) +
            Math.floor(Math.random() * 10),
        );
      }
      notes.push(`${source.displayName}: ${error.message}`);
    }
  }

  if (retryAfterSeconds > 0) {
    await completeQueue(
      item.model_code,
      "retrying",
      Math.max(60, retryAfterSeconds),
      "One or more source lookups were deferred; successful source results remain cached.",
      notes.join(" | "),
    );
    return "retrying" as const;
  }
  if (activeSources === 0 && retryAfterSeconds === 0) {
    if (
      allResearchSourcesPermanentlyBlocked(
        sourceStates,
        RESEARCH_SOURCES.map((source) => source.source_key),
      )
    ) {
      await completeQueue(
        item.model_code,
        "blocked",
        0,
        "All configured research sources are permanently blocked; an administrator must re-enable an eligible source.",
      );
      return "blocked";
    }
    await completeQueue(
      item.model_code,
      "retrying",
      86_400,
      "All research sources are paused, unavailable, or temporarily blocked; queue will re-check after the source policy window.",
    );
    return "retrying";
  }
  await completeQueue(
    item.model_code,
    "completed",
    (matchedSources > 0 ? CACHE_POSITIVE_DAYS : CACHE_NEGATIVE_DAYS) * 86_400,
    "",
    notes.join(" | "),
  );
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

  const counts = {
    claimed: items.length,
    completed: 0,
    retrying: 0,
    blocked: 0,
    cacheHits: 0,
    candidates: 0,
  };
  for (const item of items) {
    if (Date.now() - startedAt > MAX_WORKER_MS - 4_000) {
      await completeQueue(
        item.model_code,
        "retrying",
        60,
        "Worker time budget reached; deferred to next run.",
      );
      counts.retrying++;
      continue;
    }
    try {
      const status = await processQueueItem(item, startedAt, counts);
      if (status === "completed") counts.completed++;
      else if (status === "blocked") counts.blocked++;
      else counts.retrying++;
    } catch {
      await completeQueue(
        item.model_code,
        "retrying",
        300,
        "Research database or queue operation failed; retry scheduled.",
      );
      counts.retrying++;
    }
  }
  return counts;
}

function addFrequency(
  map: Map<string, { value: unknown; count: number }>,
  value: unknown,
) {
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
    .sort(
      (a, b) =>
        b.count - a.count ||
        JSON.stringify(a.value).localeCompare(JSON.stringify(b.value)),
    )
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

  const groups = new Map<
    string,
    {
      samples: number;
      firstSeen: number;
      lastSeen: number;
      cpu: Map<string, { value: unknown; count: number }>;
      gpu: Map<string, { value: unknown; count: number }>;
      ram: Map<string, { value: unknown; count: number }>;
      screen: Map<string, { value: unknown; count: number }>;
    }
  >();
  for (const row of rows) {
    const deep = row.deep_ua_signals ?? {};
    const modelCode =
      typeof deep.modelCode === "string" ? deep.modelCode.toUpperCase() : "";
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
    addFrequency(
      group.cpu,
      Number(deep.logicalCpuCores) > 0 ? Number(deep.logicalCpuCores) : null,
    );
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
  if (!modelCodes.length)
    return { modelsProcessed: 0, matchesWritten: 0, needsReview: 0 };

  const catalogs = (await getDatabase().query(
    `SELECT model_code,cpu_cores,gpu,ram_options,screen_resolution_px,
            field_evidence,evidence_grade_per_field
     FROM device_catalog
     WHERE model_code=ANY($1::varchar(40)[])`,
    [modelCodes],
  )) as Array<Record<string, unknown> & { model_code: string }>;
  const catalogByCode = new Map(
    catalogs.map((catalog) => [catalog.model_code, catalog]),
  );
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
        cpu: observed.cpu
          .filter((entry) => entry.count >= 2)
          .map((entry) => entry.value),
        gpu: observed.gpu
          .filter((entry) => entry.count >= 2)
          .map((entry) => entry.value),
        ram: observed.ram
          .filter((entry) => entry.count >= 2)
          .map((entry) => entry.value),
        screen: observed.screen
          .filter((entry) => entry.count >= 2)
          .map((entry) => entry.value),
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
    markets_regions: {
      expression: "ARRAY(SELECT jsonb_array_elements_text($3::jsonb))",
    },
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
  if (!row || row.review_status !== "pending")
    throw new Error("Candidate field is no longer pending review.");
  const rawValue = row.candidate_value;
  const validated = validateCandidateValue(field, rawValue);
  if (!validated.ok) throw new Error("Candidate value failed strict field validation.");
  const valueJson = JSON.stringify(validated.value);
  const currentValue = row.current_value;
  const canonical = (value: unknown): string =>
    JSON.stringify(value, (_key, item) =>
      item && typeof item === "object" && !Array.isArray(item)
        ? Object.fromEntries(
            Object.entries(item).sort(([left], [right]) => left.localeCompare(right)),
          )
        : item,
    ) ?? "null";
  if (currentValue !== null && canonical(currentValue) !== canonical(validated.value)) {
    throw new Error(
      "A different catalog value already exists. Resolve the conflict manually; no value was overwritten.",
    );
  }
  const currentGrade = String(row.current_grade ?? "empty");
  if (currentGrade === "verified") {
    throw new Error(
      "A verified catalog field is immutable to candidate review; no value was overwritten.",
    );
  }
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
    await finalizeCandidateReview(
      candidateId,
      field,
      String(row.model_code),
      reviewer,
      "approved",
      true,
    );
    return true;
  }
  const sourceUrl = String(row.source_url ?? "");
  if (!isAllowedResearchUrl(sourceUrl))
    throw new Error("Candidate source URL is outside the approved host allowlist.");
  const sourceDate = row.source_date
    ? new Date(row.source_date as string | Date).toISOString()
    : null;
  const note =
    String(row.extraction_note ?? "Reviewed candidate value.") +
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
    throw new Error(
      "Catalog value changed during review. Refresh the page and resolve the conflict.",
    );
  }
  await sql.query(
    `UPDATE device_research_candidate_fields
     SET review_status='approved',reviewed_by=$3::text,reviewed_at=now()
     WHERE candidate_id=$1::bigint AND field_name=$2::text`,
    [candidateId, field, reviewer],
  );
  await finalizeCandidateReview(
    candidateId,
    field,
    String(row.model_code),
    reviewer,
    "approved",
    false,
  );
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
  if (!SOURCE_KEYS.has(sourceKey)) throw new Error("Unknown research source.");
  const rows = await getDatabase().query(
    `UPDATE device_research_sources
     SET enabled=$2::boolean,
         source_status=CASE WHEN $2::boolean THEN 'active' ELSE source_status END,
         robots_allowed=CASE WHEN $2::boolean AND robots_allowed=false THEN NULL ELSE robots_allowed END,
         robots_checked_at=CASE WHEN $2::boolean AND robots_allowed=false THEN NULL ELSE robots_checked_at END,
         robots_policy_text=CASE WHEN $2::boolean AND robots_allowed=false THEN NULL ELSE robots_policy_text END,
         min_interval_seconds=CASE WHEN $2::boolean AND robots_allowed=false THEN $4::smallint ELSE min_interval_seconds END,
         last_error=CASE WHEN $2::boolean THEN NULL ELSE 'Paused by administrator.' END,
         updated_at=now()
     WHERE source_key=$1::varchar(40)
       AND ($2::boolean=false OR (
         (robots_allowed IS DISTINCT FROM false OR robots_checked_at<now()-interval '24 hours')
         AND (
           min_interval_seconds<=$3::smallint
           OR (robots_allowed=false AND robots_checked_at<now()-interval '24 hours')
         )
       ))
     RETURNING source_key`,
    [
      sourceKey,
      enabled,
      MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS,
      RESEARCH_SOURCES.find((source) => source.source_key === sourceKey)
        ?.baseIntervalSeconds ?? 15,
    ],
  );
  if (!rows.length)
    throw new Error("Source is blocked by robots policy or was not found.");
  if (enabled) {
    await getDatabase().query(
      `UPDATE device_catalog_missing_queue q
       SET status='queued',next_attempt_at=now(),completed_at=NULL,
           last_error=NULL,last_result_note=NULL,updated_at=now()
       WHERE q.status='blocked'
          OR (
            q.status<>'running'
            AND q.model_code IN (
              SELECT model_code FROM device_research_source_targets
              WHERE source_key=$1::varchar(40)
            )
          )`,
      [sourceKey],
    );
  }
  await getDatabase().query(
    `INSERT INTO admin_audit_events(actor_email,action,metadata)
     VALUES ($1::text,'device_research_source_changed',
       jsonb_build_object('source_key',$2::text,'enabled',$3::boolean))`,
    [reviewer, sourceKey, enabled],
  );
  return true;
}
