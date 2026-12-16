CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash char(64) PRIMARY KEY,
  actor_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS admin_sessions_expiry_idx
  ON admin_sessions (expires_at);

CREATE TABLE IF NOT EXISTS admin_audit_events (
  id bigserial PRIMARY KEY,
  actor_email text NOT NULL,
  action text NOT NULL
    CHECK (action IN ('login_success', 'login_failure', 'logout', 'record_deleted')),
  target_session_id uuid,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  expires_at timestamptz NOT NULL DEFAULT (NOW() + INTERVAL '90 days')
);

CREATE INDEX IF NOT EXISTS admin_audit_events_created_idx
  ON admin_audit_events (created_at DESC);

CREATE INDEX IF NOT EXISTS admin_audit_events_expiry_idx
  ON admin_audit_events (expires_at);

INSERT INTO schema_migrations (version)
VALUES ('0002_stage4_admin')
ON CONFLICT (version) DO NOTHING;
