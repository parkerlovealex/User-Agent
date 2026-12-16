import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [
  worker,
  migration,
  researchPage,
  core,
  cron,
  vercel,
  packageJson,
] = await Promise.all([
  readFile("src/lib/device-research.ts", "utf8"),
  readFile("db/migrations/0012_device_research_matching.sql", "utf8"),
  readFile("src/app/admin/(console)/catalog/research/page.tsx", "utf8"),
  readFile("src/lib/device-research-core.mjs", "utf8"),
  readFile("src/app/api/maintenance/device-catalog-research/route.ts", "utf8"),
  readFile("vercel.json", "utf8"),
  readFile("package.json", "utf8"),
]);

assert.match(worker, /fetchPublicUrl/);
assert.match(worker, /beforeHop:\s*async\s*\(hop\)\s*=>\s*safeSourceHop\(hop\)/);
assert.match(worker, /robotsAllows/);
assert.match(worker, /wikipedia_en/);
assert.doesNotMatch(worker, /wikidata|gsmarena/i);
assert.doesNotMatch(core, /wikidata\.org|query\.wikidata\.org/i);
assert.match(researchPage, /parseRows/);
assert.doesNotMatch(researchPage, /as\s+Promise\s*</);
assert.match(worker, /isAllowedResearchUrl/);
assert.match(worker, /robotsAllows/);
assert.match(worker, /robotsCrawlDelaySeconds/);
assert.match(worker, /MAX_SUPPORTED_ROBOTS_CRAWL_DELAY_SECONDS/);
assert.match(worker, /min_interval_seconds/);
assert.match(worker, /daily_budget/);
assert.match(worker, /retryDelaySeconds/);
assert.match(worker, /researchCacheKey/);
assert.match(worker, /CACHE_POSITIVE_DAYS\s*=\s*30/);
assert.match(worker, /CACHE_NEGATIVE_DAYS\s*=\s*7/);
assert.match(worker, /consent_status='accepted'/);
assert.match(worker, /DELETE FROM device_catalog_signal_matches WHERE expires_at<=now\(\)/);
assert.match(worker, /deep_ua_signals->>'modelCodeSource'='user_agent'/);
assert.match(worker, /model_match_suggested:\s*false/);
assert.doesNotMatch(worker, /model_match_suggested:\s*true/);
assert.doesNotMatch(worker, /fetch\s*\(\s*[^"`]/);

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
assert.match(migration, /expires_at timestamptz NOT NULL DEFAULT/);
assert.match(migration, /VALUES\s*\(\s*'wikipedia_en'/);
assert.match(migration, /device_research_reviewed/);
assert.match(migration, /device_signal_reviewed/);
assert.match(migration, /VALUES \('0012_device_research_matching'\)/);
assert.doesNotMatch(migration, /\bDROP\s+(?:TABLE|COLUMN)\b/i);

assert.match(cron, /isAuthorizedCron\(request\)/);
assert.match(cron, /processDeviceResearchBatch/);
assert.match(cron, /runDeviceSignalMatching/);
assert.match(vercel, /\/api\/maintenance\/device-catalog-research/);
assert.match(packageJson, /check:device-research-safety/);

process.stdout.write(
  "Device research SSRF/robots/rate-limit/cache/consent/admin-review/typed-query/source-policy static safety checks passed.\n",
);
