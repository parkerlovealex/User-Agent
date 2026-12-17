-- 2.5.0 Stage 2 + Stage 3: slow public-source research and signal consistency review.
-- Forward-only. Existing visitor collection, consent notice, retention and catalog rows remain unchanged.

ALTER TABLE device_catalog_missing_queue
  DROP CONSTRAINT device_catalog_missing_queue_status_check,
  ADD CONSTRAINT device_catalog_missing_queue_status_check
    CHECK (status IN ('pending','queued','running','retrying','completed','blocked')),
  ADD COLUMN locked_at timestamptz,
  ADD COLUMN locked_by uuid,
  ADD COLUMN completed_at timestamptz,
  ADD COLUMN last_source_key varchar(40),
  ADD COLUMN last_result_note varchar(500);

CREATE INDEX device_catalog_missing_queue_due_idx
  ON device_catalog_missing_queue(status,next_attempt_at,updated_at)
  WHERE status IN ('pending','queued','retrying','completed');

CREATE TABLE device_research_sources (
  source_key varchar(40) PRIMARY KEY,
  display_name varchar(120) NOT NULL,
  hostname varchar(253) NOT NULL,
  adapter varchar(40) NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  source_version varchar(60) NOT NULL,
  min_interval_seconds smallint NOT NULL DEFAULT 8
    CHECK (min_interval_seconds BETWEEN 5 AND 3600),
  daily_budget smallint NOT NULL DEFAULT 80
    CHECK (daily_budget BETWEEN 1 AND 1000),
  requests_today smallint NOT NULL DEFAULT 0
    CHECK (requests_today BETWEEN 0 AND 1000),
  budget_reset_at date NOT NULL DEFAULT CURRENT_DATE,
  last_request_at timestamptz,
  robots_checked_at timestamptz,
  robots_allowed boolean,
  blocked_until timestamptz,
  source_status varchar(20) NOT NULL DEFAULT 'active'
    CHECK (source_status IN ('active','blocked','error')),
  last_error varchar(500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(hostname,adapter)
);

CREATE TABLE device_research_cache (
  cache_key varchar(200) PRIMARY KEY,
  model_code varchar(40) NOT NULL REFERENCES device_catalog(model_code) ON DELETE CASCADE,
  source_key varchar(40) NOT NULL REFERENCES device_research_sources(source_key),
  source_version varchar(60) NOT NULL,
  etag varchar(500),
  last_modified varchar(200),
  result_payload jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(result_payload)='object'),
  is_negative boolean NOT NULL DEFAULT false,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  CHECK (expires_at > fetched_at)
);
CREATE INDEX device_research_cache_expiry_idx
  ON device_research_cache(expires_at);

CREATE TABLE device_research_candidates (
  id bigserial PRIMARY KEY,
  model_code varchar(40) NOT NULL REFERENCES device_catalog(model_code) ON DELETE CASCADE,
  source_key varchar(40) NOT NULL REFERENCES device_research_sources(source_key),
  source_url text NOT NULL CHECK (source_url ~ '^https://'),
  source_title varchar(240) NOT NULL,
  source_date timestamptz,
  source_license varchar(160),
  grade varchar(16) NOT NULL DEFAULT 'candidate'
    CHECK (grade IN ('candidate','derived','verified')),
  source_content_hash char(64) NOT NULL
    CHECK (source_content_hash ~ '^[a-f0-9]{64}$'),
  extraction_note varchar(1000) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','partial','approved','rejected')),
  fetched_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(model_code,source_key,source_content_hash)
);
CREATE INDEX device_research_candidates_review_idx
  ON device_research_candidates(status,created_at DESC);

CREATE TABLE device_research_candidate_fields (
  candidate_id bigint NOT NULL REFERENCES device_research_candidates(id) ON DELETE CASCADE,
  field_name varchar(80) NOT NULL CHECK (field_name IN (
    'brand','device_name','codename','release_date','markets_regions',
    'chipset','cpu_cores','gpu','ram_options','storage_options',
    'screen_resolution_px','ppi','android_versions_supported',
    'build_ids_per_version','firmware_pda_version','security_patch_level',
    'sku_csc_region_code'
  )),
  candidate_value jsonb NOT NULL,
  grade varchar(16) NOT NULL DEFAULT 'candidate'
    CHECK (grade IN ('candidate','derived','verified')),
  extraction_note varchar(1000) NOT NULL,
  review_status varchar(16) NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending','approved','rejected')),
  reviewed_by text,
  reviewed_at timestamptz,
  PRIMARY KEY(candidate_id,field_name)
);
CREATE INDEX device_research_candidate_fields_review_idx
  ON device_research_candidate_fields(review_status,candidate_id);

CREATE TABLE device_catalog_field_history (
  id bigserial PRIMARY KEY,
  model_code varchar(40) NOT NULL REFERENCES device_catalog(model_code) ON DELETE CASCADE,
  field_name varchar(80) NOT NULL,
  previous_value jsonb,
  new_value jsonb NOT NULL,
  previous_grade varchar(16) NOT NULL,
  new_grade varchar(16) NOT NULL CHECK (new_grade IN ('candidate','derived','verified')),
  source_url text NOT NULL CHECK (source_url ~ '^https://'),
  source_date timestamptz,
  reviewer text NOT NULL,
  action varchar(20) NOT NULL CHECK (action IN ('candidate_accepted','candidate_rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX device_catalog_field_history_idx
  ON device_catalog_field_history(model_code,field_name,created_at DESC);

CREATE TABLE device_catalog_signal_matches (
  id bigserial PRIMARY KEY,
  model_code varchar(40) NOT NULL REFERENCES device_catalog(model_code) ON DELETE CASCADE,
  signature_hash char(64) NOT NULL CHECK (signature_hash ~ '^[a-f0-9]{64}$'),
  observation_count integer NOT NULL CHECK (observation_count >= 2),
  observed_signals jsonb NOT NULL CHECK (jsonb_typeof(observed_signals)='object'),
  comparisons jsonb NOT NULL CHECK (jsonb_typeof(comparisons)='object'),
  compared_signal_count smallint NOT NULL DEFAULT 0 CHECK (compared_signal_count BETWEEN 0 AND 4),
  compatible_count smallint NOT NULL DEFAULT 0 CHECK (compatible_count BETWEEN 0 AND 4),
  ambiguous_count smallint NOT NULL DEFAULT 0 CHECK (ambiguous_count BETWEEN 0 AND 4),
  conflict_count smallint NOT NULL DEFAULT 0 CHECK (conflict_count BETWEEN 0 AND 4),
  confidence smallint NOT NULL DEFAULT 0 CHECK (confidence BETWEEN 0 AND 100),
  status varchar(20) NOT NULL
    CHECK (status IN ('needs_review','corroborated','insufficient','acknowledged','ignored')),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now()+interval '90 days'),
  reviewed_by text,
  reviewed_at timestamptz,
  review_note varchar(500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(model_code,signature_hash)
);
CREATE INDEX device_catalog_signal_matches_review_idx
  ON device_catalog_signal_matches(status,updated_at DESC);
CREATE INDEX device_catalog_signal_matches_model_idx
  ON device_catalog_signal_matches(model_code,last_seen_at DESC);
CREATE INDEX device_catalog_signal_matches_expiry_idx
  ON device_catalog_signal_matches(expires_at);

INSERT INTO device_research_sources(
  source_key,display_name,hostname,adapter,enabled,source_version,
  min_interval_seconds,daily_budget,source_status
) VALUES (
  'wikipedia_en',
  'English Wikipedia (secondary public reference)',
  'en.wikipedia.org',
  'mediawiki_rest',
  true,
  'mediawiki-rest-v1-2026-12',
  8,
  80,
  'active'
)
ON CONFLICT(source_key) DO NOTHING;

-- Extend the existing audit vocabulary without removing any prior action.
ALTER TABLE admin_audit_events
  DROP CONSTRAINT admin_audit_events_action_check,
  ADD CONSTRAINT admin_audit_events_action_check CHECK (action IN (
    'login_success','login_failure','logout','record_deleted',
    'abuse_report_reviewed','abuse_report_dismissed','smartlink_disabled_for_abuse',
    'bulk_import_job_created','bulk_import_job_cancelled','bulk_import_job_retried',
    'device_research_reviewed','device_signal_reviewed','device_research_source_changed'
  ));

INSERT INTO schema_migrations(version)
VALUES ('0012_device_research_matching')
ON CONFLICT DO NOTHING;
