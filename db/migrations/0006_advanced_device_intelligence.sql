-- 2.2.0 advanced intelligence fields. The migration runner applies this file and its
-- schema_migrations ledger entry in one transaction; a failed run leaves no partial DDL.

ALTER TABLE smartlink_clicks
  ADD COLUMN advanced_signals jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(advanced_signals) = 'object'),
  ADD COLUMN vercel_metadata jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(vercel_metadata) = 'object'),
  ADD COLUMN fingerprint_v2_hash text
    CHECK (fingerprint_v2_hash ~ '^[0-9a-f]{64}$'),
  ADD COLUMN fingerprint_v2_version varchar(16),
  ADD COLUMN fingerprint_v2_signals jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(fingerprint_v2_signals) = 'object'),
  ADD COLUMN fingerprint_v2_duplicate_candidate boolean NOT NULL DEFAULT false,
  ADD COLUMN fingerprint_v2_match_count integer NOT NULL DEFAULT 0
    CHECK (fingerprint_v2_match_count >= 0),
  ADD COLUMN fingerprint_v2_signal_count smallint NOT NULL DEFAULT 0
    CHECK (fingerprint_v2_signal_count BETWEEN 0 AND 9),
  ADD COLUMN trust_score_version varchar(32),
  ADD COLUMN trust_evidence_categories jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(trust_evidence_categories) = 'array'),
  DROP CONSTRAINT smartlink_clicks_consent_status_check,
  ADD CONSTRAINT smartlink_fingerprint_v2_version_check CHECK (
    (fingerprint_v2_hash IS NULL OR fingerprint_v2_version IS NOT NULL)
    AND (NOT fingerprint_v2_duplicate_candidate OR fingerprint_v2_hash IS NOT NULL)
    AND (fingerprint_v2_hash IS NOT NULL OR fingerprint_v2_match_count = 0)
    AND (fingerprint_v2_duplicate_candidate = (fingerprint_v2_match_count > 0))
  );

-- Existing scored 2.1.0 visits keep their score and receive an explicit legacy label.
-- Declined rows remain unclassified and contain no intelligence fields.
UPDATE smartlink_clicks
SET trust_score_version = 'trust-v1-legacy',
    trust_evidence_categories = '["legacy_unclassified"]'::jsonb
WHERE consent_status = 'accepted'
  AND trust_score IS NOT NULL;

ALTER TABLE smartlink_clicks
  ADD CONSTRAINT smartlink_trust_score_version_check CHECK (
    trust_score IS NULL OR trust_score_version IS NOT NULL
  ),
  ADD CONSTRAINT smartlink_clicks_consent_status_check CHECK (
    (
      consent_status = 'accepted'
      AND click_reference IS NOT NULL
      AND consented_at IS NOT NULL
      AND notice_revision IS NOT NULL
      AND consent_notice IS NOT NULL
    )
    OR (
      consent_status = 'declined'
      AND ROW(
        click_reference,
        consented_at,
        notice_revision,
        consent_notice,
        raw_user_agent,
        browser_name,
        browser_version,
        browser_engine,
        application_name,
        application_version,
        in_app_browser,
        webview,
        operating_system,
        operating_system_version,
        device_type,
        device_platform,
        mobile,
        manufacturer,
        device_brand,
        device_family,
        device_model,
        touchscreen,
        touch_points,
        device_memory_estimate,
        logical_cpu_cores,
        architecture,
        bitness,
        screen_width,
        screen_height,
        available_screen_width,
        available_screen_height,
        viewport_width,
        viewport_height,
        device_pixel_ratio,
        screen_orientation,
        color_depth,
        fingerprint_hash,
        fingerprint_version,
        trust_score,
        risk_level,
        risk_explanation,
        raw_payload,
        ip_address,
        user_agent,
        collected_at,
        fingerprint_v2_hash,
        fingerprint_v2_version,
        trust_score_version
      ) IS NULL
      AND NOT duplicate_device
      AND positive_reasons = '[]'::jsonb
      AND negative_reasons = '[]'::jsonb
      AND client_hints = '{}'::jsonb
      AND detection_sources = '{}'::jsonb
      AND detection_confidence = '{}'::jsonb
      AND availability = '{}'::jsonb
      AND normalized_signals = '{}'::jsonb
      AND advanced_signals = '{}'::jsonb
      AND vercel_metadata = '{}'::jsonb
      AND fingerprint_v2_signals = '{}'::jsonb
      AND NOT fingerprint_v2_duplicate_candidate
      AND fingerprint_v2_match_count = 0
      AND fingerprint_v2_signal_count = 0
      AND trust_evidence_categories = '[]'::jsonb
    )
  );

ALTER TABLE smartlink_security_counts
  ADD COLUMN trust_score_version varchar(32) NOT NULL DEFAULT 'trust-v1-legacy'
    CHECK (length(trust_score_version) BETWEEN 1 AND 32),
  ADD COLUMN trust_evidence_categories jsonb NOT NULL
    DEFAULT '["legacy_unclassified"]'::jsonb
    CHECK (jsonb_typeof(trust_evidence_categories) = 'array');

-- Security counters already contain trust assessments; label those historic assessments.
UPDATE smartlink_security_counts
SET trust_score_version = 'trust-v1-legacy',
    trust_evidence_categories = '["legacy_unclassified"]'::jsonb;

-- Partial indexes cover only rows with a v2 hash or a versioned trust assessment.
CREATE INDEX smartlink_clicks_fingerprint_v2_idx
  ON smartlink_clicks (fingerprint_v2_hash, clicked_at DESC)
  WHERE fingerprint_v2_hash IS NOT NULL;

CREATE INDEX smartlink_clicks_trust_version_idx
  ON smartlink_clicks (trust_score_version, clicked_at DESC)
  WHERE trust_score_version IS NOT NULL;

CREATE INDEX smartlink_security_counts_trust_version_idx
  ON smartlink_security_counts (trust_score_version, bucket_day DESC)
  WHERE trust_score_version IS NOT NULL;

-- Invalidate consent openings issued under the 2.1.0 collection notice/policy revision.
-- Fresh installs move from revision 1 to 2; existing settings are otherwise preserved.
UPDATE smartlink_settings
SET revision = revision + 1
WHERE singleton;

INSERT INTO schema_migrations(version)
VALUES ('0006_advanced_device_intelligence')
ON CONFLICT DO NOTHING;
