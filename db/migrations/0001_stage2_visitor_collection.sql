CREATE TABLE IF NOT EXISTS schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS visitor_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_token_hash char(64) NOT NULL UNIQUE,
  consent_version text NOT NULL,
  consented_at timestamptz NOT NULL,
  first_seen timestamptz NOT NULL DEFAULT NOW(),
  last_seen timestamptz NOT NULL DEFAULT NOW(),
  expires_at timestamptz NOT NULL,
  ip_address inet,
  user_agent text NOT NULL DEFAULT '',
  browser_name text,
  browser_version text,
  os_name text,
  os_version text,
  device_type text,
  device_vendor text,
  device_model text,
  in_app_browser text,
  detection_confidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  client_hints jsonb NOT NULL DEFAULT '{}'::jsonb,
  language text,
  timezone text,
  screen_width integer CHECK (screen_width BETWEEN 0 AND 10000),
  screen_height integer CHECK (screen_height BETWEEN 0 AND 10000),
  country text,
  country_code char(2),
  region text,
  city text,
  latitude double precision,
  longitude double precision,
  isp text,
  organization text,
  asn text,
  network_domain text,
  proxy boolean,
  vpn boolean,
  tor boolean,
  hosting boolean,
  network_provider_status text NOT NULL DEFAULT 'not_requested'
    CHECK (network_provider_status IN ('available', 'unavailable', 'not_requested')),
  traffic_class text NOT NULL DEFAULT 'unknown'
    CHECK (traffic_class IN ('human', 'bot', 'link_preview', 'unknown')),
  traffic_confidence smallint NOT NULL DEFAULT 0
    CHECK (traffic_confidence BETWEEN 0 AND 100),
  traffic_reason text,
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS consent_records (
  id bigserial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES visitor_sessions(id) ON DELETE CASCADE,
  consent_version text NOT NULL,
  accepted_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  UNIQUE (session_id, consent_version)
);

CREATE TABLE IF NOT EXISTS page_views (
  id bigserial PRIMARY KEY,
  event_id uuid NOT NULL UNIQUE,
  session_id uuid NOT NULL REFERENCES visitor_sessions(id) ON DELETE CASCADE,
  path varchar(512) NOT NULL,
  referrer text,
  user_agent text NOT NULL DEFAULT '',
  browser_name text,
  os_name text,
  device_type text,
  in_app_browser text,
  detection_confidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  traffic_class text NOT NULL
    CHECK (traffic_class IN ('human', 'bot', 'link_preview', 'unknown')),
  traffic_confidence smallint NOT NULL CHECK (traffic_confidence BETWEEN 0 AND 100),
  language text,
  timezone text,
  screen_width integer CHECK (screen_width BETWEEN 0 AND 10000),
  screen_height integer CHECK (screen_height BETWEEN 0 AND 10000),
  viewed_at timestamptz NOT NULL DEFAULT NOW(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS ip_intelligence_cache (
  ip_address inet PRIMARY KEY,
  country text,
  country_code char(2),
  region text,
  city text,
  latitude double precision,
  longitude double precision,
  isp text,
  organization text,
  asn text,
  domain text,
  proxy boolean,
  vpn boolean,
  tor boolean,
  hosting boolean,
  lookup_status text NOT NULL
    CHECK (lookup_status IN ('available', 'unavailable')),
  fetched_at timestamptz NOT NULL DEFAULT NOW(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key_hash char(64) NOT NULL,
  window_start timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count >= 0),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (bucket_key_hash, window_start)
);

CREATE INDEX IF NOT EXISTS visitor_sessions_last_seen_idx
  ON visitor_sessions (last_seen DESC);

CREATE INDEX IF NOT EXISTS visitor_sessions_first_seen_idx
  ON visitor_sessions (first_seen DESC);

CREATE INDEX IF NOT EXISTS visitor_sessions_ip_idx
  ON visitor_sessions (ip_address, last_seen DESC);

CREATE INDEX IF NOT EXISTS visitor_sessions_browser_idx
  ON visitor_sessions (browser_name, last_seen DESC);

CREATE INDEX IF NOT EXISTS visitor_sessions_os_idx
  ON visitor_sessions (os_name, last_seen DESC);

CREATE INDEX IF NOT EXISTS visitor_sessions_traffic_class_idx
  ON visitor_sessions (traffic_class, last_seen DESC);

CREATE INDEX IF NOT EXISTS visitor_sessions_country_idx
  ON visitor_sessions (country_code, last_seen DESC);

CREATE INDEX IF NOT EXISTS visitor_sessions_app_idx
  ON visitor_sessions (in_app_browser, last_seen DESC);

CREATE INDEX IF NOT EXISTS page_views_session_viewed_idx
  ON page_views (session_id, viewed_at DESC);

CREATE INDEX IF NOT EXISTS page_views_viewed_idx
  ON page_views (viewed_at DESC);

CREATE INDEX IF NOT EXISTS page_views_path_idx
  ON page_views (path, viewed_at DESC);

CREATE INDEX IF NOT EXISTS page_views_traffic_class_idx
  ON page_views (traffic_class, viewed_at DESC);

CREATE INDEX IF NOT EXISTS page_views_app_idx
  ON page_views (in_app_browser, viewed_at DESC);

CREATE INDEX IF NOT EXISTS consent_records_accepted_idx
  ON consent_records (accepted_at DESC);

CREATE INDEX IF NOT EXISTS ip_intelligence_cache_expiry_idx
  ON ip_intelligence_cache (expires_at);

CREATE INDEX IF NOT EXISTS rate_limit_buckets_expiry_idx
  ON rate_limit_buckets (expires_at);

INSERT INTO schema_migrations (version)
VALUES ('0001_stage2_visitor_collection')
ON CONFLICT (version) DO NOTHING;
