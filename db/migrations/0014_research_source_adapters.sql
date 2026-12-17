-- 2.6.0: add official Wikidata exact-model research, the pilot-derived GSMArena
-- API-Anything-compatible tier-1 adapter, robots policy caching, and safe source targets.
-- Forward-only. No catalog values are promoted and no existing evidence is rewritten.

ALTER TABLE device_research_sources
  ADD COLUMN robots_policy_text text,
  ADD COLUMN hourly_budget smallint NOT NULL DEFAULT 80
    CHECK (hourly_budget BETWEEN 1 AND 1000),
  ADD COLUMN requests_this_hour smallint NOT NULL DEFAULT 0
    CHECK (requests_this_hour BETWEEN 0 AND 1000),
  ADD COLUMN hour_reset_at timestamptz NOT NULL DEFAULT date_trunc('hour', now());

ALTER TABLE device_research_sources
  ADD CONSTRAINT device_research_sources_robots_policy_size_check
    CHECK (robots_policy_text IS NULL OR length(robots_policy_text) <= 131072);

CREATE TABLE device_research_source_targets (
  model_code varchar(40) NOT NULL
    REFERENCES device_catalog(model_code) ON DELETE CASCADE,
  source_key varchar(40) NOT NULL
    REFERENCES device_research_sources(source_key) ON DELETE CASCADE,
  source_locator varchar(240) NOT NULL
    CHECK (source_locator ~ '^model-[1-9][0-9]{0,9}$'),
  source_url text NOT NULL CHECK (source_url ~ '^https://www\.wikidata\.org/wiki/Q[1-9][0-9]{0,11}$'),
  source_date timestamptz,
  grade varchar(16) NOT NULL DEFAULT 'candidate'
    CHECK (grade IN ('candidate','derived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(model_code,source_key),
  UNIQUE(source_key,source_locator)
);

CREATE INDEX device_research_source_targets_lookup_idx
  ON device_research_source_targets(source_key,model_code);

INSERT INTO device_research_sources(
  source_key,display_name,hostname,adapter,enabled,source_version,
  min_interval_seconds,hourly_budget,daily_budget,source_status
) VALUES
  (
    'wikidata_wdqs',
    'Wikidata official Query Service (CC0 structured data)',
    'query.wikidata.org',
    'wikidata_sparql',
    true,
    'wdqs-exact-model-number-p13351-v1',
    10,
    10,
    30,
    'active'
  ),
  (
    'gsmarena',
    'GSMArena (API-Anything pilot-compatible HTML operation; candidate only)',
    'www.gsmarena.com',
    'api_anything_html',
    true,
    'api-anything-pilot-compatible-tier1-v1',
    15,
    4,
    8,
    'active'
  )
ON CONFLICT(source_key) DO NOTHING;

INSERT INTO schema_migrations(version)
VALUES ('0014_research_source_adapters')
ON CONFLICT DO NOTHING;
