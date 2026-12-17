CREATE TABLE smartlinks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL CHECK (length(trim(name)) > 0),
  slug varchar(32) UNIQUE NOT NULL CHECK (slug ~ '^[A-Za-z0-9_-]{16}$'),
  destination_url text NOT NULL CHECK (destination_url ~ '^https?://' AND length(destination_url) <= 2048),
  status text NOT NULL CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE smartlink_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  notice_extra varchar(400) NOT NULL DEFAULT '',
  retention_days integer NOT NULL DEFAULT 30 CHECK (retention_days BETWEEN 1 AND 365),
  collection_enabled boolean NOT NULL DEFAULT true,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0)
);
INSERT INTO smartlink_settings DEFAULT VALUES;

CREATE TABLE smartlink_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  smartlink_id uuid NOT NULL REFERENCES smartlinks(id) ON DELETE CASCADE,
  click_reference uuid NOT NULL UNIQUE,
  clicked_at timestamptz NOT NULL DEFAULT now(),
  consent_status text NOT NULL CHECK (consent_status = 'accepted'),
  consented_at timestamptz NOT NULL,
  notice_revision integer NOT NULL,
  consent_notice text NOT NULL,
  raw_user_agent text,
  browser_name text, browser_version text, browser_engine text,
  application_name text, application_version text, in_app_browser boolean, webview text,
  operating_system text, operating_system_version text,
  device_type text, device_platform text, mobile boolean,
  manufacturer text, device_brand text, device_family text, device_model text,
  touchscreen boolean, touch_points integer CHECK (touch_points >= 0),
  device_memory_estimate real CHECK (device_memory_estimate > 0),
  logical_cpu_cores integer CHECK (logical_cpu_cores > 0),
  architecture text, bitness text,
  screen_width integer, screen_height integer,
  available_screen_width integer, available_screen_height integer,
  viewport_width integer, viewport_height integer,
  device_pixel_ratio real, screen_orientation text, color_depth integer,
  client_hints jsonb NOT NULL, detection_sources jsonb NOT NULL,
  detection_confidence jsonb NOT NULL, availability jsonb NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > clicked_at)
);

CREATE INDEX smartlink_clicks_link_date ON smartlink_clicks (smartlink_id, clicked_at DESC);
CREATE INDEX smartlink_clicks_date ON smartlink_clicks (clicked_at DESC, id DESC);
CREATE INDEX smartlink_clicks_browser ON smartlink_clicks (browser_name);
CREATE INDEX smartlink_clicks_os ON smartlink_clicks (operating_system);
CREATE INDEX smartlink_clicks_model ON smartlink_clicks (device_model);
CREATE INDEX smartlink_clicks_category ON smartlink_clicks (device_type);
CREATE INDEX smartlink_clicks_expiry ON smartlink_clicks (expires_at);
ALTER TABLE admin_audit_events ADD COLUMN target_record_id uuid;
