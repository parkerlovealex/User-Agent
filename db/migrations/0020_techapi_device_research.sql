-- 2.9.0: TechAPI static smartphone/SoC/GPU research adapter.
-- Forward-only and idempotent. Source is inserted disabled; no fetch occurs until an admin enables it.
ALTER TABLE device_research_sources
  ADD COLUMN IF NOT EXISTS last_success_at timestamptz;

CREATE TABLE IF NOT EXISTS techapi_collection_cache (
  collection varchar(24) PRIMARY KEY
    CHECK (collection IN ('smartphones','socs','gpus','device-catalog')),
  payload jsonb NOT NULL
    CHECK (jsonb_typeof(payload)='object'),
  content_hash char(64) NOT NULL
    CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  fetched_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  CHECK (expires_at > fetched_at)
);
CREATE INDEX IF NOT EXISTS techapi_collection_cache_expiry_idx
  ON techapi_collection_cache(expires_at);

INSERT INTO device_research_sources(
  source_key,display_name,hostname,adapter,enabled,source_version,
  min_interval_seconds,hourly_budget,daily_budget,source_status
) VALUES (
  'techapi',
  'TechAPI (static smartphones, SoC and GPU data; CC-BY-SA 4.0)',
  'gettechapi.github.io',
  'techapi_static_json',
  false,
  'techapi-static-json-cc-by-sa-v1-2026-12',
  5,
  6,
  12,
  'active'
)
ON CONFLICT(source_key) DO NOTHING;

INSERT INTO schema_migrations(version)
VALUES ('0020_techapi_device_research')
ON CONFLICT DO NOTHING;
