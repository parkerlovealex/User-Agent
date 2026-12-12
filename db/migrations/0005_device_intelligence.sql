-- Existing links keep their original navigation until their operator chooses a fallback.
ALTER TABLE smartlinks
  ADD COLUMN fallback_url text,
  ADD COLUMN link_revision integer NOT NULL DEFAULT 1 CHECK (link_revision > 0);
UPDATE smartlinks SET fallback_url = destination_url WHERE fallback_url IS NULL;
ALTER TABLE smartlinks
  ALTER COLUMN fallback_url SET NOT NULL,
  ADD CONSTRAINT smartlinks_fallback_url_check
    CHECK (fallback_url ~ '^https?://' AND length(fallback_url) <= 2048),
  DROP CONSTRAINT smartlinks_slug_check,
  ADD CONSTRAINT smartlinks_slug_check CHECK (slug ~ '^[A-Za-z0-9_-]{1,32}$');

-- The installer seeds a newly created singleton. Existing operators keep their settings.
ALTER TABLE smartlink_settings ALTER COLUMN retention_days SET DEFAULT 90;

-- Historical consent records retain every original observation and their original expiry.
-- New fingerprint and assessment fields remain absent on those records.
ALTER TABLE smartlink_clicks
  DROP CONSTRAINT smartlink_clicks_consent_status_check,
  ALTER COLUMN click_reference DROP NOT NULL,
  ALTER COLUMN consented_at DROP NOT NULL,
  ALTER COLUMN notice_revision DROP NOT NULL,
  ALTER COLUMN consent_notice DROP NOT NULL,
  ALTER COLUMN client_hints SET DEFAULT '{}',
  ALTER COLUMN detection_sources SET DEFAULT '{}',
  ALTER COLUMN detection_confidence SET DEFAULT '{}',
  ALTER COLUMN availability SET DEFAULT '{}',
  ADD COLUMN fingerprint_hash text CHECK (fingerprint_hash ~ '^[0-9a-f]{64}$'),
  ADD COLUMN fingerprint_version varchar(16),
  ADD COLUMN duplicate_device boolean NOT NULL DEFAULT false,
  ADD COLUMN trust_score smallint CHECK (trust_score BETWEEN 0 AND 100),
  ADD COLUMN risk_level text CHECK (risk_level IN ('Low','Medium','High','Critical')),
  ADD COLUMN positive_reasons jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(positive_reasons) = 'array'),
  ADD COLUMN negative_reasons jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(negative_reasons) = 'array'),
  ADD COLUMN risk_explanation text,
  ADD COLUMN raw_payload jsonb CHECK (jsonb_typeof(raw_payload) = 'object'),
  ADD COLUMN normalized_signals jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(normalized_signals) = 'object'),
  ADD COLUMN ip_address inet,
  ADD COLUMN user_agent text,
  ADD COLUMN collected_at timestamptz,
  ADD CONSTRAINT smartlink_fingerprint_version_check
    CHECK ((fingerprint_hash IS NULL OR fingerprint_version IS NOT NULL) AND (NOT duplicate_device OR fingerprint_hash IS NOT NULL)),
  ADD CONSTRAINT smartlink_clicks_consent_status_check CHECK (
    (consent_status = 'accepted' AND click_reference IS NOT NULL AND consented_at IS NOT NULL
      AND notice_revision IS NOT NULL AND consent_notice IS NOT NULL)
    OR (consent_status = 'declined'
      AND ROW(click_reference, consented_at, notice_revision, consent_notice, raw_user_agent,
        browser_name, browser_version, browser_engine, application_name, application_version,
        in_app_browser, webview, operating_system, operating_system_version, device_type,
        device_platform, mobile, manufacturer, device_brand, device_family, device_model,
        touchscreen, touch_points, device_memory_estimate, logical_cpu_cores, architecture,
        bitness, screen_width, screen_height, available_screen_width, available_screen_height,
        viewport_width, viewport_height, device_pixel_ratio, screen_orientation, color_depth,
        fingerprint_hash, fingerprint_version, trust_score, risk_level, risk_explanation,
        raw_payload, ip_address, user_agent, collected_at) IS NULL
      AND NOT duplicate_device AND positive_reasons = '[]' AND negative_reasons = '[]'
      AND client_hints = '{}' AND detection_sources = '{}' AND detection_confidence = '{}'
      AND availability = '{}' AND normalized_signals = '{}')
  );

-- Device/IP histories are derived from live visits. Deletion cannot leave a second copy behind.
CREATE INDEX smartlink_clicks_fingerprint_idx ON smartlink_clicks
  (fingerprint_hash, fingerprint_version, clicked_at DESC) WHERE fingerprint_hash IS NOT NULL;
CREATE INDEX smartlink_clicks_ip_idx ON smartlink_clicks
  (ip_address, clicked_at DESC) WHERE ip_address IS NOT NULL;
CREATE INDEX smartlink_clicks_risk_idx ON smartlink_clicks
  (risk_level, clicked_at DESC) WHERE risk_level IS NOT NULL;

-- Invalid input is counted without any visitor, link, request identifier or submitted data.
CREATE TABLE smartlink_security_counts (
  bucket_day date NOT NULL,
  reason text NOT NULL CHECK (reason IN ('invalid_token','invalid_payload')),
  request_count bigint NOT NULL DEFAULT 1 CHECK (request_count > 0),
  trust_score smallint NOT NULL CHECK (trust_score BETWEEN 0 AND 100),
  risk_level text NOT NULL CHECK (risk_level IN ('Low','Medium','High','Critical')),
  positive_reasons jsonb NOT NULL CHECK (jsonb_typeof(positive_reasons) = 'array'),
  negative_reasons jsonb NOT NULL CHECK (jsonb_typeof(negative_reasons) = 'array'),
  risk_explanation text NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (bucket_day, reason)
);

INSERT INTO schema_migrations(version) VALUES ('0005_device_intelligence')
ON CONFLICT DO NOTHING;
