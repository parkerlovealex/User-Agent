-- 2.3.2: bind the original referrer to the signed opening, retain a hashed first-party
-- visitor key, and support server-only records when no client payload is received.
-- Migrations 0001-0008 are unchanged. This migration is transactional and forward-only.

ALTER TABLE smartlink_clicks
  ADD COLUMN visitor_cookie_hash char(64)
    CHECK (visitor_cookie_hash IS NULL OR visitor_cookie_hash ~ '^[0-9a-f]{64}$'),
  ADD COLUMN request_metadata jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(request_metadata) = 'object');

ALTER TABLE smartlink_clicks
  DROP CONSTRAINT smartlink_clicks_consent_status_check,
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
      AND visitor_cookie_hash IS NULL
      AND request_metadata = '{}'::jsonb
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
    OR (
      consent_status = 'server_only'
      AND click_reference IS NOT NULL
      AND consented_at IS NULL
      AND notice_revision IS NOT NULL
      AND consent_notice IS NOT NULL
      AND ROW(
        consented_at,
        screen_width,
        screen_height,
        available_screen_width,
        available_screen_height,
        viewport_width,
        viewport_height,
        device_pixel_ratio,
        screen_orientation,
        color_depth,
        touch_points,
        logical_cpu_cores,
        raw_payload,
        collected_at,
        fingerprint_hash,
        fingerprint_version,
        trust_score,
        risk_level,
        risk_explanation,
        fingerprint_v2_hash,
        fingerprint_v2_version,
        trust_score_version
      ) IS NULL
      AND NOT duplicate_device
      AND positive_reasons = '[]'::jsonb
      AND negative_reasons = '[]'::jsonb
      AND normalized_signals = '{}'::jsonb
      AND advanced_signals = '{}'::jsonb
      AND fingerprint_v2_signals = '{}'::jsonb
      AND NOT fingerprint_v2_duplicate_candidate
      AND fingerprint_v2_match_count = 0
      AND fingerprint_v2_signal_count = 0
      AND trust_evidence_categories = '[]'::jsonb
    )
  );

CREATE INDEX smartlink_clicks_visitor_cookie_idx
  ON smartlink_clicks (visitor_cookie_hash, clicked_at DESC)
  WHERE visitor_cookie_hash IS NOT NULL;
CREATE INDEX smartlink_clicks_server_only_idx
  ON smartlink_clicks (clicked_at DESC)
  WHERE consent_status = 'server_only';

-- Invalidate openings signed with the previous token format and notice semantics.
UPDATE smartlink_settings SET revision = revision + 1 WHERE singleton;

INSERT INTO schema_migrations(version)
VALUES ('0009_compact_opening_notice')
ON CONFLICT DO NOTHING;
