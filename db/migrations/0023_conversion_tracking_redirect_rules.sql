-- 3.1.0 conversion goals, signed postbacks and ordered redirect rules.
-- Forward-only and idempotent; compatible with schema_migrations ledger.
CREATE TABLE IF NOT EXISTS conversion_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL,
  link_id uuid REFERENCES smartlinks(id) ON DELETE CASCADE,
  value_required boolean NOT NULL DEFAULT false,
  currency char(3) NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  secret_hash char(64) NOT NULL CHECK (secret_hash ~ '^[a-f0-9]{64}$'),
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS conversion_goals_link_idx ON conversion_goals(link_id, enabled);
CREATE TABLE IF NOT EXISTS smartlink_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id uuid NOT NULL REFERENCES conversion_goals(id) ON DELETE CASCADE,
  link_id uuid NOT NULL REFERENCES smartlinks(id) ON DELETE CASCADE,
  click_id uuid REFERENCES smartlink_clicks(id) ON DELETE SET NULL,
  value numeric(18,6),
  currency char(3) NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  idempotency_key varchar(128) NOT NULL,
  converted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(goal_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS smartlink_conversions_link_time_idx ON smartlink_conversions(link_id,converted_at DESC);
CREATE INDEX IF NOT EXISTS smartlink_conversions_goal_time_idx ON smartlink_conversions(goal_id,converted_at DESC);
CREATE TABLE IF NOT EXISTS smartlink_redirect_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id uuid NOT NULL REFERENCES smartlinks(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK(position>=0),
  device_type varchar(16) CHECK(device_type IN ('mobile','tablet','desktop')),
  os varchar(24) CHECK(os IN ('android','ios','windows','macos','linux')),
  country char(2) CHECK(country ~ '^[A-Z]{2}$'),
  language varchar(16),
  destination_url text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(link_id,position)
);
CREATE INDEX IF NOT EXISTS smartlink_redirect_rules_link_idx ON smartlink_redirect_rules(link_id,position) WHERE enabled;
CREATE TABLE IF NOT EXISTS conversion_postback_rate (
  bucket text PRIMARY KEY,
  requests integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS conversion_postback_nonces (
  goal_id uuid NOT NULL REFERENCES conversion_goals(id) ON DELETE CASCADE,
  signature_hash char(64) NOT NULL CHECK (signature_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY(goal_id,signature_hash)
);
CREATE INDEX IF NOT EXISTS conversion_postback_nonces_expiry_idx ON conversion_postback_nonces(expires_at);
INSERT INTO schema_migrations(version) VALUES ('0023_conversion_tracking_redirect_rules')
ON CONFLICT DO NOTHING;
