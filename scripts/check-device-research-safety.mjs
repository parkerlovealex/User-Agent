import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [
  worker,
  migration,
  adapterMigration,
  activationMigration,
  techapiMigration,
  postgresTest,
  researchPage,
  core,
  adapters,
  apiAnythingSpec,
  cron,
  vercel,
  packageJson,
] = await Promise.all([
  readFile("src/lib/device-research.ts", "utf8"),
  readFile("db/migrations/0012_device_research_matching.sql", "utf8"),
  readFile("db/migrations/0014_research_source_adapters.sql", "utf8"),
  readFile("db/migrations/0015_enable_gsmarena_candidate_source.sql", "utf8"),
  readFile("db/migrations/0020_techapi_device_research.sql", "utf8"),
  readFile("tests/support/local-postgres.mjs", "utf8"),
  readFile("src/app/admin/(console)/catalog/research/page.tsx", "utf8"),
  readFile("src/lib/device-research-core.mjs", "utf8"),
  readFile("src/lib/device-research-adapters.mjs", "utf8"),
  readFile("api-anything/sites/gsmarena.json", "utf8"),
  readFile("src/app/api/maintenance/device-catalog-research/route.ts", "utf8"),
  readFile("vercel.json", "utf8"),
  readFile("package.json", "utf8"),
]);

assert.match(worker, /fetchPublicUrl/);
assert.match(
  worker,
  /beforeHop:\s*async\s*\(hop\)\s*=>\s*safeSourceHop\(source,\s*hop/,
);
assert.match(worker, /robotsAllows/);
assert.match(worker, /wikipedia_en/);
assert.match(worker, /wikidata_wdqs/);
assert.match(worker, /gsmarena/);
assert.match(worker, /techapi_static_json/);
assert.ok(adapters.includes("gettechapi.github.io"));
assert.match(worker, /isAllowedTechApiUrl/);
assert.match(worker, /isAllowedTechApiSourceUrl/);
assert.ok(worker.includes("maxBytes: 12 * 1024 * 1024"));
assert.match(worker, /source_key:\s*"gsmarena",\s*enabled:\s*true/);
assert.match(worker, /source_key:\s*"wikidata_wdqs",\s*enabled:\s*true/);
assert.match(worker, /source_key:\s*"wikipedia_en",\s*enabled:\s*true/);
assert.match(worker, /source\.hostname/);
assert.match(worker, /requestUrl\.hostname\.toLowerCase\(\) !== source\.hostname/);
assert.match(worker, /result\.status === 429 \? 1_800 : 300/);
assert.match(worker, /retryAfterSeconds: 86_400/);
assert.doesNotMatch(worker, /npx/);
assert.match(worker, /robots_policy_text/);
assert.match(worker, /MAX_RESEARCH_BATCH\s*=\s*3/);
assert.match(worker, /MAX_WORKER_MS\s*=\s*42_000/);
assert.match(worker, /buildWikidataQuery/);
assert.match(worker, /extractWikidataFacts/);
assert.match(worker, /extractGsmaFacts/);
assert.match(worker, /persistGsmaArenaTarget/);
assert.match(worker, /allResearchSourcesPermanentlyBlocked/);
assert.match(worker, /return "blocked"/);
assert.match(worker, /WHERE q\.status='blocked'/);
assert.match(
  worker,
  /device_catalog_missing_queue q[\s\S]*?source_key=\$1::varchar\(40\)/,
);
assert.match(worker, /const locator = `model-\$\{gsmarenaId\}`/);
assert.doesNotMatch(worker, /fetch\s*\(\s*[^"`]/);

assert.match(adapters, /wdt:P13351/);
assert.match(adapters, /LIMIT 100/);
assert.match(adapters, /wdt:P4723/);
assert.match(apiAnythingSpec, /#specs-list tr/);
assert.match(apiAnythingSpec, /td\.nfo/);
assert.match(adapters, /exactModelCodeMatch/);
assert.match(adapters, /www\.gsmarena\.com/);
assert.match(adapters, /query\.wikidata\.org/);
assert.ok(
  adapters.includes(
    "https://${TECHAPI_HOST}/TechAPI/v1/smartphones/${phone.slug}/index.json",
  ),
);
assert.match(adapters, /TECHAPI_HOST/);
assert.match(adapters, /\^\[a-z0-9\]\[a-z0-9-\]\{0,119\}\$/);
const adapterTypes = await readFile("src/lib/device-research-adapters.d.mts", "utf8");
const sourceKeyDeclaration = adapterTypes.match(
  /export type ResearchSourceKey\s*=\s*([^;]+);/,
);
assert.ok(sourceKeyDeclaration, "ResearchSourceKey union must be declared.");
const declaredSourceKeys = [...sourceKeyDeclaration[1].matchAll(/"([a-z0-9_]+)"/g)]
  .map((match) => match[1])
  .sort();
const expectedSourceKeys = ["gsmarena", "techapi", "wikidata_wdqs", "wikipedia_en"];
assert.deepEqual(declaredSourceKeys, expectedSourceKeys);
const registryBlock = worker.match(
  /const RESEARCH_SOURCES = \[([\s\S]*?)\] as const satisfies/,
);
assert.ok(
  registryBlock,
  "Research source registry must be checked against ResearchSourceKey.",
);
const registrySourceKeys = [
  ...registryBlock[1].matchAll(/source_key:\s*"([a-z0-9_]+)"/g),
]
  .map((match) => match[1])
  .sort();
assert.deepEqual(registrySourceKeys, expectedSourceKeys);
const policyBlock = adapters.match(/const policies = \{([\s\S]*?)\n    \};/);
assert.ok(policyBlock, "Research URL policy map must exist.");
const policySourceKeys = [...policyBlock[1].matchAll(/^\s{6}([a-z0-9_]+):/gm)]
  .map((match) => match[1])
  .sort();
assert.deepEqual(policySourceKeys, expectedSourceKeys);
assert.match(adapterTypes, /export function exactModelCodeMatch/);
assert.match(adapterTypes, /export function buildWikidataQuery/);
assert.match(adapterTypes, /export function extractGsmaFacts/);
assert.match(adapterTypes, /export function extractWikidataFacts/);
assert.match(adapterTypes, /export function isAllowedResearchUrl/);
assert.match(adapterTypes, /export function extractTechApiExactFacts/);
assert.match(adapterTypes, /export function isAllowedTechApiUrl/);
assert.match(adapterTypes, /export function isAllowedTechApiSourceUrl/);

const spec = JSON.parse(apiAnythingSpec);
assert.equal(spec.name, "gsmarena");
assert.equal(spec.operations[0].name, "specs");
assert.equal(spec.operations[0].readOnly, true);
assert.equal(spec.operations[0].minTier, 1);
assert.equal(spec.operations[0].request.method, "GET");
assert.equal(spec.operations[0].request.url, "https://www.gsmarena.com/{slug}.php");
assert.equal(spec.operations[0].slots[0].at[0], "path:1");
assert.equal(spec.operations[0].slots[0].template, "{slug}.php");
assert.equal(spec.operations[0].match.host, "www.gsmarena.com");
assert.equal(spec.operations[0].response.html.items, "#specs-list tr");
assert.equal(spec.operations[0].response.html.fields.spec, "td.nfo@data-spec");
assert.match(spec.operations[0].params[0].pattern, /model-/);

assert.match(researchPage, /four candidate-only adapters/i);
assert.ok(researchPage.includes("CC BY-SA 4.0"));
assert.match(researchPage, /techapi_cache_collections/);
assert.match(researchPage, /techapi_fresh_cache_collections/);
assert.match(researchPage, /15 seconds minimum/i);
assert.match(core, /researchCacheKey/);
assert.match(worker, /robotsCrawlDelaySeconds/);
assert.match(worker, /MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS/);
assert.match(worker, /min_interval_seconds/);
assert.match(worker, /daily_budget/);
assert.match(worker, /hourly_budget/);
assert.match(worker, /requests_this_hour/);
assert.match(worker, /hour_reset_at/);
assert.match(worker, /retryDelaySeconds/);
assert.match(worker, /researchCacheKey/);
assert.match(worker, /CACHE_POSITIVE_DAYS\s*=\s*30/);
assert.match(worker, /CACHE_NEGATIVE_DAYS\s*=\s*7/);
assert.match(worker, /consent_status='accepted'/);
assert.match(
  worker,
  /DELETE FROM device_catalog_signal_matches WHERE expires_at<=now\(\)/,
);
assert.match(worker, /deep_ua_signals->>'modelCodeSource'='user_agent'/);
assert.match(worker, /model_match_suggested:\s*false/);
assert.doesNotMatch(worker, /model_match_suggested:\s*true/);

for (const table of [
  "device_research_sources",
  "device_research_cache",
  "device_research_candidates",
  "device_research_candidate_fields",
  "device_catalog_field_history",
  "device_catalog_signal_matches",
]) {
  assert.match(migration, new RegExp(`CREATE TABLE ${table}`));
}
assert.match(migration, /robots_allowed/);
assert.match(migration, /requests_today/);
assert.match(migration, /retrying/);
assert.match(migration, /VALUES\s*\(\s*'wikipedia_en'/);
assert.match(migration, /VALUES \('0012_device_research_matching'\)/);
assert.doesNotMatch(migration, /\bDROP\s+(?:TABLE|COLUMN)\b/i);

assert.match(adapterMigration, /ALTER TABLE device_research_sources/);
assert.match(adapterMigration, /robots_policy_text/);
assert.match(adapterMigration, /CREATE TABLE device_research_source_targets/);
assert.match(adapterMigration, /'wikidata_wdqs'/);
assert.match(adapterMigration, /'gsmarena'/);
assert.match(adapterMigration, /'gsmarena',[\s\S]*?'api_anything_html',[\s\S]*?true/);
assert.match(
  adapterMigration,
  /'wikidata_wdqs',[\s\S]*?'wikidata_sparql',[\s\S]*?true/,
);
assert.match(adapterMigration, /'api_anything_html',\s*true/);
assert.match(adapterMigration, /min_interval_seconds,hourly_budget,daily_budget/);
assert.match(adapterMigration, /15,\s*4,\s*8/);
assert.match(adapterMigration, /10,\s*10,\s*30/);
assert.match(adapterMigration, /VALUES \('0014_research_source_adapters'\)/);
assert.match(adapterMigration, /model-\[1-9\]/);
assert.doesNotMatch(adapterMigration, /\bDROP\s+(?:TABLE|COLUMN)\b/i);

assert.match(activationMigration, /SET enabled = true/);
assert.match(activationMigration, /source_status = 'active'/);
assert.match(activationMigration, /robots_allowed = NULL/);
assert.ok(activationMigration.includes("greatest(min_interval_seconds, 15)"));
assert.ok(activationMigration.includes("least(hourly_budget, 4)"));
assert.ok(activationMigration.includes("least(daily_budget, 8)"));
assert.ok(activationMigration.includes("0015_enable_gsmarena_candidate_source"));
assert.doesNotMatch(activationMigration, /DROP\s+(?:TABLE|COLUMN)/i);

assert.match(postgresTest, /ORDER BY source_key/);
assert.match(postgresTest, /source_key:\s*"gsmarena",\s*enabled:\s*true/);
assert.match(postgresTest, /source_key:\s*"wikidata_wdqs",\s*enabled:\s*true/);
assert.match(postgresTest, /source_key:\s*"wikipedia_en",\s*enabled:\s*true/);
assert.match(postgresTest, /0015_enable_gsmarena_candidate_source/);
assert.match(postgresTest, /preserving stricter administrator pacing/);

assert.match(cron, /isAuthorizedCron\(request\)/);
assert.match(cron, /processDeviceResearchBatch\(3\)/);
assert.match(cron, /runDeviceSignalMatching/);
assert.match(vercel, /\/api\/maintenance\/device-catalog-research/);
assert.match(packageJson, /check:device-research-safety/);

process.stdout.write(
  "Device research multi-source SSRF/robots/rate-limit/cache/candidate-grade/admin-review safety checks passed.\n",
);

assert.match(techapiMigration, /CREATE TABLE IF NOT EXISTS techapi_collection_cache/);
assert.ok(techapiMigration.includes("'gettechapi.github.io'"));
assert.match(techapiMigration, /'techapi_static_json'/);
assert.ok(
  techapiMigration.includes("'techapi'") && techapiMigration.includes("  false,"),
);
assert.match(techapiMigration, /'0020_techapi_device_research'/);
assert.doesNotMatch(techapiMigration, /\\bDROP\\s+(?:TABLE|COLUMN)\\b/i);
assert.match(worker, /verified catalog field is immutable/);
assert.ok(worker.includes("cached && isTechApiSearchPayload(cached.payload)"));
assert.match(worker, /blocked_until=CASE WHEN \$1::integer>0 THEN/);
assert.ok(worker.includes("Attribution: https://github.com/GetTechAPI/TechAPI"));
