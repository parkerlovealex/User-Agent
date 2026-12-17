-- 2.4.0 advanced link management, QR metadata, bulk jobs and security operations.
-- Forward-only. Existing visit rows, consent revision, retention and migrations 0001-0009 are preserved.

CREATE TABLE smartlink_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(80) NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  parent_id uuid REFERENCES smartlink_folders(id) ON DELETE SET NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (parent_id, name)
);

CREATE TABLE smartlink_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(40) NOT NULL UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 40),
  color_token varchar(32) NOT NULL DEFAULT 'neutral',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE smartlinks
  ADD COLUMN expires_at timestamptz,
  ADD COLUMN expiration_message varchar(500) NOT NULL DEFAULT '',
  ADD COLUMN expired_destination text,
  ADD COLUMN scheduled_start_at timestamptz,
  ADD COLUMN scheduled_end_at timestamptz,
  ADD COLUMN max_visits bigint CHECK (max_visits IS NULL OR max_visits > 0),
  ADD COLUMN max_completed_visits bigint CHECK (max_completed_visits IS NULL OR max_completed_visits > 0),
  ADD COLUMN expires_timezone varchar(80) NOT NULL DEFAULT 'UTC',
  ADD COLUMN scheduled_timezone varchar(80) NOT NULL DEFAULT 'UTC',
  ADD COLUMN notice_openings bigint NOT NULL DEFAULT 0 CHECK (notice_openings >= 0),
  ADD COLUMN completed_visits bigint NOT NULL DEFAULT 0 CHECK (completed_visits >= 0),
  ADD COLUMN cancelled_visits bigint NOT NULL DEFAULT 0 CHECK (cancelled_visits >= 0),
  ADD COLUMN expired_at timestamptz,
  ADD COLUMN usage_limit_destination text,
  ADD COLUMN usage_limit_message varchar(500) NOT NULL DEFAULT '',
  ADD COLUMN password_hash text,
  ADD COLUMN password_failed_count integer NOT NULL DEFAULT 0 CHECK (password_failed_count >= 0),
  ADD COLUMN password_locked_until timestamptz,
  ADD COLUMN single_use boolean NOT NULL DEFAULT false,
  ADD COLUMN redeemed_at timestamptz,
  ADD COLUMN archived_at timestamptz,
  ADD COLUMN deleted_at timestamptz,
  ADD COLUMN is_favorite boolean NOT NULL DEFAULT false,
  ADD COLUMN is_pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN folder_id uuid REFERENCES smartlink_folders(id) ON DELETE SET NULL,
  ADD COLUMN private_notes text NOT NULL DEFAULT '',
  ADD COLUMN revision_number integer NOT NULL DEFAULT 1 CHECK (revision_number > 0),
  ADD COLUMN qr_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN security_status text NOT NULL DEFAULT 'unknown'
    CHECK (security_status IN ('unknown','safe','suspicious','quarantined','blocked')),
  ADD COLUMN security_reason text,
  ADD COLUMN security_checked_at timestamptz,
  ADD CONSTRAINT smartlinks_expired_destination_check
    CHECK (expired_destination IS NULL OR expired_destination ~ '^https?://'),
  ADD CONSTRAINT smartlinks_usage_destination_check
    CHECK (usage_limit_destination IS NULL OR usage_limit_destination ~ '^https?://'),
  ADD CONSTRAINT smartlinks_schedule_check
    CHECK (scheduled_start_at IS NULL OR scheduled_end_at IS NULL OR scheduled_end_at > scheduled_start_at),
  ADD CONSTRAINT smartlinks_expiration_message_length CHECK (length(expiration_message) <= 500),
  ADD CONSTRAINT smartlinks_usage_message_length CHECK (length(usage_limit_message) <= 500);

-- Backfill only observable 2.3.2 decisions. Closed-tab openings were intentionally not stored and cannot be reconstructed.
UPDATE smartlinks s SET
  notice_openings = coalesce((SELECT count(*) FROM smartlink_clicks c
    WHERE c.smartlink_id=s.id AND c.consent_status IN ('accepted','declined','server_only')),0),
  completed_visits = coalesce((SELECT count(*) FROM smartlink_clicks c
    WHERE c.smartlink_id=s.id AND c.consent_status IN ('accepted','server_only')),0),
  cancelled_visits = coalesce((SELECT count(*) FROM smartlink_clicks c
    WHERE c.smartlink_id=s.id AND c.consent_status='declined'),0);

CREATE INDEX smartlinks_lifecycle_idx ON smartlinks(status, expires_at, scheduled_start_at, scheduled_end_at)
  WHERE deleted_at IS NULL AND archived_at IS NULL;
CREATE INDEX smartlinks_folder_idx ON smartlinks(folder_id) WHERE folder_id IS NOT NULL;
CREATE INDEX smartlinks_security_idx ON smartlinks(security_status, updated_at DESC);
CREATE INDEX smartlinks_recycle_idx ON smartlinks(deleted_at DESC) WHERE deleted_at IS NOT NULL;
CREATE INDEX smartlinks_archived_idx ON smartlinks(archived_at DESC) WHERE archived_at IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX smartlinks_public_lifecycle_idx ON smartlinks(canonical_slug)
  WHERE status='active' AND archived_at IS NULL AND deleted_at IS NULL;

CREATE TABLE smartlink_tag_assignments (
  smartlink_id uuid NOT NULL REFERENCES smartlinks(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES smartlink_tags(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (smartlink_id, tag_id)
);

CREATE TABLE smartlink_destination_revisions (
  id bigserial PRIMARY KEY,
  smartlink_id uuid NOT NULL REFERENCES smartlinks(id) ON DELETE CASCADE,
  revision_number integer NOT NULL CHECK (revision_number > 0),
  previous_destination text NOT NULL,
  new_destination text NOT NULL,
  actor_email text NOT NULL,
  reason varchar(500) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (smartlink_id, revision_number)
);
CREATE INDEX smartlink_destination_revisions_link_idx
  ON smartlink_destination_revisions(smartlink_id, created_at DESC);

CREATE TABLE smartlink_qr_designs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  smartlink_id uuid NOT NULL UNIQUE REFERENCES smartlinks(id) ON DELETE CASCADE,
  design jsonb NOT NULL DEFAULT '{"template":"classic","foreground":"#111827","background":"#ffffff","cornerColor":"#111827","dot":"square","cornerPattern":"square","quietZone":4,"level":"M","logoScale":0}'::jsonb
    CHECK (jsonb_typeof(design) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE smartlink_qr_events (
  id bigserial PRIMARY KEY,
  smartlink_id uuid NOT NULL REFERENCES smartlinks(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('created','downloaded','completed_visit')),
  format text CHECK (format IS NULL OR format IN ('png','svg','jpg','pdf','zip')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX smartlink_qr_events_link_idx ON smartlink_qr_events(smartlink_id, created_at DESC);

CREATE TABLE smartlink_bulk_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_email text,
  job_type text NOT NULL CHECK (job_type IN ('url_import','qr_export','bulk_edit','bulk_delete')),
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','running','completed','failed','cancelled')),
  total_rows integer NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
  processed_rows integer NOT NULL DEFAULT 0 CHECK (processed_rows >= 0),
  successful_rows integer NOT NULL DEFAULT 0 CHECK (successful_rows >= 0),
  failed_rows integer NOT NULL DEFAULT 0 CHECK (failed_rows >= 0),
  idempotency_key varchar(128),
  result_summary jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(result_summary) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CHECK (processed_rows <= total_rows OR total_rows = 0),
  UNIQUE (actor_email, idempotency_key)
);
CREATE INDEX smartlink_bulk_jobs_status_idx ON smartlink_bulk_jobs(status, created_at DESC);

CREATE TABLE smartlink_bulk_job_rows (
  id bigserial PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES smartlink_bulk_jobs(id) ON DELETE CASCADE,
  row_number integer NOT NULL CHECK (row_number > 0),
  destination_url text,
  requested_slug text CHECK (requested_slug IS NULL OR length(requested_slug) <= 8192),
  internal_description varchar(120),
  result_status text NOT NULL DEFAULT 'pending'
    CHECK (result_status IN ('pending','created','duplicate','invalid','alias_unavailable','failed')),
  result_message varchar(500) NOT NULL DEFAULT '',
  smartlink_id uuid REFERENCES smartlinks(id) ON DELETE SET NULL,
  UNIQUE (job_id, row_number)
);

CREATE TABLE smartlink_blocked_domains (
  id bigserial PRIMARY KEY,
  domain text NOT NULL UNIQUE,
  reason varchar(500) NOT NULL DEFAULT '',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (domain = lower(domain) AND position('/' in domain) = 0)
);
CREATE TABLE smartlink_allowed_domains (
  id bigserial PRIMARY KEY,
  domain text NOT NULL UNIQUE,
  note varchar(500) NOT NULL DEFAULT '',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (domain = lower(domain) AND position('/' in domain) = 0)
);
CREATE TABLE smartlink_security_checks (
  id bigserial PRIMARY KEY,
  smartlink_id uuid NOT NULL REFERENCES smartlinks(id) ON DELETE CASCADE,
  classification text NOT NULL CHECK (classification IN ('safe','unknown','suspicious','blocked')),
  provider text NOT NULL DEFAULT 'local-policy',
  confidence numeric(5,4) CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
  explanation varchar(1000) NOT NULL DEFAULT '',
  checked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX smartlink_security_checks_link_idx ON smartlink_security_checks(smartlink_id, checked_at DESC);

CREATE TABLE smartlink_quarantine (
  id bigserial PRIMARY KEY,
  smartlink_id uuid NOT NULL UNIQUE REFERENCES smartlinks(id) ON DELETE CASCADE,
  detection_source varchar(120) NOT NULL,
  reason varchar(1000) NOT NULL,
  confidence numeric(5,4) CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','restored','disabled','deleted')),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE smartlink_abuse_investigations (
  id bigserial PRIMARY KEY,
  report_id uuid REFERENCES smartlink_abuse_reports(id) ON DELETE SET NULL,
  smartlink_id uuid REFERENCES smartlinks(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','investigating','resolved','dismissed')),
  admin_notes text NOT NULL DEFAULT '',
  final_decision varchar(500) NOT NULL DEFAULT '',
  assigned_to text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE admin_sessions
  ADD COLUMN user_agent_summary varchar(300),
  ADD COLUMN ip_hash char(64),
  ADD COLUMN last_activity_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN revoked_at timestamptz;
CREATE INDEX admin_sessions_active_idx ON admin_sessions(expires_at, last_activity_at)
  WHERE revoked_at IS NULL;

CREATE TABLE admin_mfa (
  actor_email text PRIMARY KEY,
  secret_ciphertext text,
  enabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE admin_mfa_recovery_codes (
  id bigserial PRIMARY KEY,
  actor_email text NOT NULL,
  code_hash char(64) NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(actor_email, code_hash)
);

CREATE TABLE smartlink_data_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_email text,
  verification_hash char(64),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','completed','rejected')),
  request_note varchar(500) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days')
);

CREATE TABLE smartlink_security_events (
  id bigserial PRIMARY KEY,
  event_type varchar(80) NOT NULL,
  severity text NOT NULL CHECK (severity IN ('info','warning','critical')),
  target_smartlink_id uuid REFERENCES smartlinks(id) ON DELETE SET NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days')
);
CREATE INDEX smartlink_security_events_date_idx ON smartlink_security_events(created_at DESC);

CREATE TABLE smartlink_lifecycle_events (
  id bigserial PRIMARY KEY,
  smartlink_id uuid REFERENCES smartlinks(id) ON DELETE SET NULL,
  actor_email text NOT NULL,
  action varchar(64) NOT NULL CHECK (action IN (
    'created','updated','expired','scheduled','usage_limited','password_changed',
    'single_use_redeemed','archived','restored','recycled','permanently_deleted',
    'favorited','unfavorited','pinned','unpinned','folder_changed','tags_changed',
    'destination_rolled_back','bulk_updated','duplicated'
  )),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail)='object'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX smartlink_lifecycle_events_link_idx
  ON smartlink_lifecycle_events(smartlink_id, created_at DESC);
CREATE INDEX smartlink_lifecycle_events_created_idx
  ON smartlink_lifecycle_events(created_at DESC);

ALTER TABLE smartlinks
  ADD CONSTRAINT smartlinks_timezone_check CHECK (
    length(expires_timezone) BETWEEN 1 AND 80 AND length(scheduled_timezone) BETWEEN 1 AND 80
  );

-- Extend the existing administrative audit action vocabulary for import-job lifecycle.
ALTER TABLE admin_audit_events
  DROP CONSTRAINT admin_audit_events_action_check,
  ADD CONSTRAINT admin_audit_events_action_check CHECK (action IN (
    'login_success','login_failure','logout','record_deleted',
    'abuse_report_reviewed','abuse_report_dismissed','smartlink_disabled_for_abuse',
    'bulk_import_job_created','bulk_import_job_cancelled','bulk_import_job_retried'
  ));

-- Stage B: resumable bulk imports. Rows retain their parsed source values so a
-- failed row can be retried/exported without storing uploaded files.
ALTER TABLE smartlink_bulk_jobs
  ADD COLUMN attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  ADD COLUMN started_at timestamptz,
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN error_message varchar(1000) NOT NULL DEFAULT '',
  ADD COLUMN request_hash char(64),
  ADD COLUMN worker_token uuid,
  ADD COLUMN locked_until timestamptz,
  ADD COLUMN expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
  ADD CONSTRAINT smartlink_bulk_jobs_request_hash_check
    CHECK (request_hash IS NULL OR request_hash ~ '^[a-f0-9]{64}$');
CREATE INDEX smartlink_bulk_jobs_lease_idx
  ON smartlink_bulk_jobs(locked_until) WHERE status='running';

ALTER TABLE smartlink_bulk_job_rows
  ADD COLUMN source_row jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(source_row)='object'),
  ADD COLUMN attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  ADD COLUMN processing_started_at timestamptz,
  ADD COLUMN processed_at timestamptz;
ALTER TABLE smartlink_bulk_job_rows
  DROP CONSTRAINT smartlink_bulk_job_rows_result_status_check,
  ADD CONSTRAINT smartlink_bulk_job_rows_result_status_check
    CHECK (result_status IN ('pending','processing','created','duplicate','invalid','alias_unavailable','failed'));
CREATE INDEX smartlink_bulk_job_rows_pending_idx
  ON smartlink_bulk_job_rows(job_id,row_number) WHERE result_status IN ('pending','processing');

-- Link-level row identity makes import retries idempotent even if a worker exits
-- after inserting a short URL but before marking its result row complete.
ALTER TABLE smartlinks
  ADD COLUMN bulk_job_id uuid REFERENCES smartlink_bulk_jobs(id) ON DELETE SET NULL,
  ADD COLUMN bulk_row_number integer CHECK (bulk_row_number IS NULL OR bulk_row_number > 0);
CREATE UNIQUE INDEX smartlinks_bulk_row_uidx
  ON smartlinks(bulk_job_id,bulk_row_number)
  WHERE bulk_job_id IS NOT NULL AND bulk_row_number IS NOT NULL;

-- Stage C: operational security controls. The release remains on migration 0010
-- because no production database has been migrated or deployed.
ALTER TABLE admin_mfa
  ADD COLUMN pending_secret_ciphertext text,
  ADD COLUMN failed_attempts integer NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  ADD COLUMN locked_until timestamptz,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE smartlink_security_checks
  ADD COLUMN expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
  ADD COLUMN requested_by text;
ALTER TABLE smartlink_quarantine
  ADD COLUMN previous_link_status text,
  ADD COLUMN previous_security_status text;
CREATE INDEX smartlink_security_checks_expiry_idx ON smartlink_security_checks(expires_at);

ALTER TABLE smartlink_data_deletion_requests
  ADD COLUMN visitor_cookie_hash char(64),
  ADD COLUMN verified_at timestamptz,
  ADD COLUMN processed_by text,
  ADD COLUMN processed_at timestamptz,
  ADD CONSTRAINT smartlink_deletion_cookie_hash_check
    CHECK (visitor_cookie_hash IS NULL OR visitor_cookie_hash ~ '^[a-f0-9]{64}$');
CREATE INDEX smartlink_deletion_queue_idx
  ON smartlink_data_deletion_requests(status, created_at DESC);

ALTER TABLE admin_audit_events
  ADD COLUMN target_smartlink_id uuid REFERENCES smartlinks(id) ON DELETE SET NULL,
  ADD COLUMN metadata jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(metadata)='object');
CREATE INDEX admin_audit_events_target_link_idx
  ON admin_audit_events(target_smartlink_id, created_at DESC)
  WHERE target_smartlink_id IS NOT NULL;

ALTER TABLE admin_audit_events
  DROP CONSTRAINT admin_audit_events_action_check,
  ADD CONSTRAINT admin_audit_events_action_check CHECK (action IN (
    'login_success','login_failure','logout','record_deleted',
    'abuse_report_reviewed','abuse_report_dismissed','smartlink_disabled_for_abuse',
    'bulk_import_job_created','bulk_import_job_cancelled','bulk_import_job_retried',
    'domain_blocked','domain_unblocked','domain_allowed','domain_allow_removed',
    'security_check_run','quarantine_restored','quarantine_disabled','quarantine_deleted',
    'mfa_enabled','mfa_disabled','session_revoked','sessions_revoked',
    'deletion_request_created','deletion_request_verified','deletion_request_completed','deletion_request_rejected'
  ));

-- This release adds no new client collection and does not change the notice revision.
INSERT INTO schema_migrations(version)
VALUES ('0010_advanced_link_platform')
ON CONFLICT DO NOTHING;
