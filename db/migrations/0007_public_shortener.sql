-- 2.3.0 public shortener fields. Existing Smartlinks remain administrator-created.
ALTER TABLE smartlinks
  ADD COLUMN source text NOT NULL DEFAULT 'admin_created',
  ADD COLUMN internal_number bigint,
  ADD COLUMN is_custom_alias boolean NOT NULL DEFAULT false,
  ADD COLUMN canonical_slug text GENERATED ALWAYS AS (lower(slug)) STORED,
  ADD CONSTRAINT smartlinks_source_check
    CHECK (source IN ('admin_created', 'public_shortener')),
  ADD CONSTRAINT smartlinks_internal_number_check
    CHECK (
      (source = 'admin_created' AND internal_number IS NULL)
      OR (source = 'public_shortener' AND internal_number IS NOT NULL AND internal_number > 0)
    ),
  ADD CONSTRAINT smartlinks_public_slug_check
    CHECK (
      source <> 'public_shortener'
      OR (
        slug ~ '^[34679CdfHjKmnPrUvWxY]{4,7}$'
        AND (
          is_custom_alias
          OR (
            length(slug) = 4
            AND slug ~ '[A-Z]'
            AND slug ~ '[a-z]'
            AND slug ~ '[0-9]'
          )
        )
      )
    );

-- Sequence values are never reused, including after link deletion or transaction rollback.
CREATE SEQUENCE smartlink_public_link_number_seq
  AS bigint
  START WITH 1
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  NO CYCLE;

-- A single canonical key enforces case-insensitive uniqueness across both link sources.
CREATE UNIQUE INDEX smartlinks_canonical_slug_uidx
  ON smartlinks (canonical_slug);
CREATE UNIQUE INDEX smartlinks_internal_number_uidx
  ON smartlinks (internal_number)
  WHERE internal_number IS NOT NULL;
CREATE INDEX smartlinks_source_created_idx
  ON smartlinks (source, created_at DESC);

-- Public abuse reports retain no raw IP or User-Agent. The optional IP value is HMACed.
CREATE TABLE smartlink_abuse_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  smartlink_id uuid NOT NULL REFERENCES smartlinks(id) ON DELETE CASCADE,
  slug_snapshot varchar(32) NOT NULL,
  reason text NOT NULL
    CHECK (reason IN ('spam', 'malware', 'phishing', 'impersonation', 'other')),
  details varchar(500) NOT NULL DEFAULT '',
  reporter_ip_hash char(64)
    CHECK (reporter_ip_hash IS NULL OR reporter_ip_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'reviewed', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by text,
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at)
);

CREATE INDEX smartlink_abuse_reports_status_created_idx
  ON smartlink_abuse_reports (status, created_at DESC);
CREATE INDEX smartlink_abuse_reports_expiry_idx
  ON smartlink_abuse_reports (expires_at);

ALTER TABLE admin_audit_events
  ADD COLUMN target_abuse_report_id uuid
    REFERENCES smartlink_abuse_reports(id) ON DELETE SET NULL;

ALTER TABLE admin_audit_events
  DROP CONSTRAINT admin_audit_events_action_check,
  ADD CONSTRAINT admin_audit_events_action_check
    CHECK (action IN (
      'login_success',
      'login_failure',
      'logout',
      'record_deleted',
      'abuse_report_reviewed',
      'abuse_report_dismissed',
      'smartlink_disabled_for_abuse'
    ));

-- Invalidate openings issued before the public shortener and revised consent experience.
UPDATE smartlink_settings
SET revision = revision + 1
WHERE singleton;

INSERT INTO schema_migrations(version)
VALUES ('0007_public_shortener')
ON CONFLICT DO NOTHING;
