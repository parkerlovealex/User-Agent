-- 2.5.0 Stage 1: deep UA observations and model-code keyed device catalog.
-- Forward-only: existing visits, consent records, retention windows and 2.4.0 features remain intact.

ALTER TABLE smartlink_clicks
  ADD COLUMN deep_ua_signals jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(deep_ua_signals) = 'object'),
  ADD CONSTRAINT smartlink_deep_ua_consent_check
    CHECK (consent_status='accepted' OR deep_ua_signals='{}'::jsonb);

CREATE TABLE device_catalog (
  model_code varchar(40) PRIMARY KEY
    CHECK (model_code ~ '^[A-Z0-9][A-Z0-9._-]{1,39}$'),
  brand varchar(80),
  device_name varchar(160),
  codename varchar(120),
  release_date date,
  markets_regions text[],
  chipset varchar(160),
  cpu_cores smallint CHECK (cpu_cores IS NULL OR cpu_cores BETWEEN 1 AND 512),
  gpu varchar(240),
  ram_options jsonb CHECK (ram_options IS NULL OR jsonb_typeof(ram_options) = 'array'),
  storage_options jsonb CHECK (storage_options IS NULL OR jsonb_typeof(storage_options) = 'array'),
  screen_resolution_px jsonb CHECK (
    screen_resolution_px IS NULL OR
    (jsonb_typeof(screen_resolution_px) = 'object'
      AND screen_resolution_px ? 'width' AND screen_resolution_px ? 'height')
  ),
  ppi numeric(7,2) CHECK (ppi IS NULL OR ppi BETWEEN 1 AND 2000),
  dpr numeric(6,3) CHECK (dpr IS NULL OR dpr BETWEEN 0.01 AND 128),
  logical_dpi numeric(7,2) CHECK (logical_dpi IS NULL OR logical_dpi BETWEEN 1 AND 2000),
  android_versions_supported jsonb CHECK (
    android_versions_supported IS NULL OR jsonb_typeof(android_versions_supported) = 'array'
  ),
  build_ids_per_version jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(build_ids_per_version) = 'object'),
  firmware_pda_version varchar(120),
  security_patch_level date,
  security_patch_month varchar(7)
    CHECK (security_patch_month IS NULL OR security_patch_month ~ '^[0-9]{4}-[0-9]{2}$'),
  sku_csc_region_code varchar(80),
  chrome_version_pairing jsonb CHECK (
    chrome_version_pairing IS NULL OR jsonb_typeof(chrome_version_pairing) = 'object'
  ),
  webview_version varchar(80),
  client_hints jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(client_hints) = 'object'),
  app_token_format varchar(1000),
  app_version_build_pairing jsonb CHECK (
    app_version_build_pairing IS NULL OR jsonb_typeof(app_version_build_pairing) = 'object'
  ),
  vendor_chipset_token varchar(240),
  webview_marker_by_app jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(webview_marker_by_app) = 'object'),
  -- Each field maps to {source_url, source_date, grade, note}.
  -- Visitor captures have no external source URL; this remains NULL rather than fabricated.
  field_evidence jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(field_evidence) = 'object'),
  evidence_grade_per_field jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(evidence_grade_per_field) = 'object'),
  -- Binding details live in device_catalog_capture_bindings and cascade with retained click rows.
  capture_session_binding jsonb NOT NULL DEFAULT
    '{"strict_tier":true,"binding_method":"retained_click_id_plus_fingerprint_v1"}'::jsonb
    CHECK (jsonb_typeof(capture_session_binding) = 'object'),
  model_suffix varchar(24),
  completeness_score numeric(5,2) NOT NULL DEFAULT 0
    CHECK (completeness_score BETWEEN 0 AND 100),
  missing_fields text[] NOT NULL DEFAULT ARRAY[]::text[],
  lookup_status text NOT NULL DEFAULT 'pending'
    CHECK (lookup_status IN ('pending','queued','in_progress','complete','blocked')),
  observation_count integer NOT NULL DEFAULT 0 CHECK (observation_count >= 0),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX device_catalog_last_seen_idx ON device_catalog(last_seen_at DESC);
CREATE INDEX device_catalog_completeness_idx ON device_catalog(completeness_score, last_seen_at DESC);
CREATE INDEX device_catalog_missing_idx ON device_catalog(lookup_status, updated_at)
  WHERE cardinality(missing_fields) > 0;

CREATE TABLE device_catalog_capture_bindings (
  model_code varchar(40) NOT NULL REFERENCES device_catalog(model_code) ON DELETE CASCADE,
  click_id uuid NOT NULL UNIQUE REFERENCES smartlink_clicks(id) ON DELETE CASCADE,
  fingerprint_version varchar(16),
  has_fingerprint boolean NOT NULL DEFAULT true CHECK (has_fingerprint),
  captured_at timestamptz NOT NULL,
  PRIMARY KEY (model_code, click_id),
  CHECK (fingerprint_version='v1')
);
CREATE INDEX device_catalog_capture_model_idx
  ON device_catalog_capture_bindings(model_code, captured_at DESC);


CREATE FUNCTION validate_device_catalog_capture_binding()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM smartlink_clicks c
    WHERE c.id=NEW.click_id
      AND c.consent_status='accepted'
      AND c.fingerprint_version='v1'
      AND c.fingerprint_hash IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Device catalog capture binding requires a consented v1 fingerprint'
      USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER device_catalog_capture_binding_before_write
  BEFORE INSERT OR UPDATE ON device_catalog_capture_bindings
  FOR EACH ROW EXECUTE FUNCTION validate_device_catalog_capture_binding();

CREATE TABLE device_catalog_missing_queue (
  model_code varchar(40) PRIMARY KEY REFERENCES device_catalog(model_code) ON DELETE CASCADE,
  missing_fields text[] NOT NULL DEFAULT ARRAY[]::text[],
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','queued','running','completed','blocked')),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_attempt_at timestamptz,
  last_error varchar(500),
  source_cursor jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(source_cursor) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX device_catalog_missing_queue_work_idx
  ON device_catalog_missing_queue(status, next_attempt_at, updated_at);


CREATE FUNCTION device_catalog_evidence_rank(grade text)
RETURNS smallint LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE grade
    WHEN 'verified' THEN 3
    WHEN 'derived' THEN 2
    WHEN 'candidate' THEN 1
    ELSE 0
  END::smallint;
$$;



CREATE FUNCTION merge_device_catalog_version_map(existing_map jsonb, incoming_map jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  item record;
  old_array jsonb;
  new_array jsonb;
  merged_array jsonb;
  result jsonb := coalesce(existing_map, '{}'::jsonb);
BEGIN
  FOR item IN SELECT key, value FROM jsonb_each(coalesce(incoming_map, '{}'::jsonb))
  LOOP
    old_array := result -> item.key;
    IF old_array IS NULL THEN old_array := '[]'::jsonb;
    ELSIF jsonb_typeof(old_array) <> 'array' THEN old_array := jsonb_build_array(old_array #>> '{}');
    END IF;
    new_array := item.value;
    IF jsonb_typeof(new_array) <> 'array' THEN new_array := jsonb_build_array(new_array #>> '{}');
    END IF;
    SELECT coalesce(jsonb_agg(to_jsonb(value)), '[]'::jsonb) INTO merged_array
    FROM (
      SELECT DISTINCT value
      FROM jsonb_array_elements_text(old_array || new_array) AS entry(value)
    ) distinct_values;
    result := jsonb_set(result, ARRAY[item.key], merged_array, true);
  END LOOP;
  RETURN result;
END;
$$;

CREATE FUNCTION merge_device_catalog_app_pairings(existing_map jsonb, incoming_map jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  item record;
  old_array jsonb;
  new_array jsonb;
  merged_array jsonb;
  result jsonb := coalesce(existing_map, '{}'::jsonb);
BEGIN
  FOR item IN SELECT key, value FROM jsonb_each(coalesce(incoming_map, '{}'::jsonb))
  LOOP
    old_array := coalesce(result -> item.key, '[]'::jsonb);
    new_array := coalesce(item.value, '[]'::jsonb);
    SELECT coalesce(jsonb_agg(value), '[]'::jsonb) INTO merged_array
    FROM (
      SELECT DISTINCT value
      FROM jsonb_array_elements(old_array || new_array) AS entry(value)
    ) distinct_values;
    result := jsonb_set(result, ARRAY[item.key], merged_array, true);
  END LOOP;
  RETURN result;
END;
$$;

CREATE FUNCTION merge_device_catalog_field_map(existing_map jsonb, incoming_map jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  item record;
  old_value jsonb;
  old_grade text;
  new_grade text;
  result jsonb := coalesce(existing_map, '{}'::jsonb);
BEGIN
  FOR item IN SELECT key, value FROM jsonb_each(coalesce(incoming_map, '{}'::jsonb))
  LOOP
    old_value := result -> item.key;
    old_grade := CASE
      WHEN jsonb_typeof(old_value)='object' THEN old_value->>'grade'
      WHEN old_value IS NULL THEN 'empty'
      ELSE trim(both '"' from old_value::text)
    END;
    new_grade := CASE
      WHEN jsonb_typeof(item.value)='object' THEN item.value->>'grade'
      ELSE trim(both '"' from item.value::text)
    END;
    IF old_value IS NULL OR device_catalog_evidence_rank(new_grade) >
       device_catalog_evidence_rank(old_grade) THEN
      result := jsonb_set(result, ARRAY[item.key], item.value, true);
    END IF;
  END LOOP;
  RETURN result;
END;
$$;

CREATE FUNCTION refresh_device_catalog_completeness()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  missing text[];
BEGIN
  missing := array_remove(ARRAY[
    CASE WHEN NEW.brand IS NULL THEN 'brand' END,
    CASE WHEN NEW.device_name IS NULL THEN 'device_name' END,
    CASE WHEN NEW.model_code IS NULL THEN 'model_code' END,
    CASE WHEN NEW.codename IS NULL THEN 'codename' END,
    CASE WHEN NEW.release_date IS NULL THEN 'release_date' END,
    CASE WHEN NEW.markets_regions IS NULL OR cardinality(NEW.markets_regions)=0 THEN 'markets_regions' END,
    CASE WHEN NEW.chipset IS NULL THEN 'chipset' END,
    CASE WHEN NEW.cpu_cores IS NULL THEN 'cpu_cores' END,
    CASE WHEN NEW.gpu IS NULL THEN 'gpu' END,
    CASE WHEN NEW.ram_options IS NULL OR NEW.ram_options='[]'::jsonb THEN 'ram_options' END,
    CASE WHEN NEW.storage_options IS NULL OR NEW.storage_options='[]'::jsonb THEN 'storage_options' END,
    CASE WHEN NEW.screen_resolution_px IS NULL OR NEW.screen_resolution_px='{}'::jsonb THEN 'screen_resolution_px' END,
    CASE WHEN NEW.ppi IS NULL THEN 'ppi' END,
    CASE WHEN NEW.dpr IS NULL THEN 'dpr' END,
    CASE WHEN NEW.logical_dpi IS NULL THEN 'logical_dpi' END,
    CASE WHEN NEW.android_versions_supported IS NULL OR NEW.android_versions_supported='[]'::jsonb THEN 'android_versions_supported' END,
    CASE WHEN NEW.build_ids_per_version='{}'::jsonb THEN 'build_ids_per_version' END,
    CASE WHEN NEW.firmware_pda_version IS NULL THEN 'firmware_pda_version' END,
    CASE WHEN NEW.security_patch_level IS NULL THEN 'security_patch_level' END,
    CASE WHEN NEW.sku_csc_region_code IS NULL THEN 'sku_csc_region_code' END,
    CASE WHEN NEW.chrome_version_pairing IS NULL OR NEW.chrome_version_pairing='{}'::jsonb THEN 'chrome_version_pairing' END,
    CASE WHEN NEW.webview_version IS NULL THEN 'webview_version' END,
    CASE WHEN NEW.client_hints='{}'::jsonb THEN 'client_hints' END,
    CASE WHEN NEW.app_token_format IS NULL THEN 'app_token_format' END,
    CASE WHEN NEW.app_version_build_pairing IS NULL OR NEW.app_version_build_pairing='{}'::jsonb THEN 'app_version_build_pairing' END,
    CASE WHEN NEW.vendor_chipset_token IS NULL THEN 'vendor_chipset_token' END,
    CASE WHEN NEW.webview_marker_by_app='{}'::jsonb THEN 'webview_marker_by_app' END
  ], NULL);
  NEW.missing_fields := missing;
  NEW.completeness_score := round(((27-cardinality(missing))::numeric/27)*100, 2);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER device_catalog_completeness_before_write
  BEFORE INSERT OR UPDATE ON device_catalog
  FOR EACH ROW EXECUTE FUNCTION refresh_device_catalog_completeness();

CREATE FUNCTION sync_device_catalog_missing_queue()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO device_catalog_missing_queue(model_code,missing_fields,status)
  VALUES (
    NEW.model_code,
    NEW.missing_fields,
    CASE WHEN cardinality(NEW.missing_fields)=0 THEN 'completed' ELSE 'pending' END
  )
  ON CONFLICT (model_code) DO UPDATE SET
    missing_fields=EXCLUDED.missing_fields,
    status=CASE
      WHEN cardinality(EXCLUDED.missing_fields)=0 THEN 'completed'
      WHEN device_catalog_missing_queue.status IN ('running','queued') THEN device_catalog_missing_queue.status
      ELSE 'pending'
    END,
    updated_at=now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER device_catalog_missing_queue_after_write
  AFTER INSERT OR UPDATE OF
    brand,device_name,codename,release_date,markets_regions,chipset,cpu_cores,gpu,
    ram_options,storage_options,screen_resolution_px,ppi,dpr,logical_dpi,
    android_versions_supported,build_ids_per_version,firmware_pda_version,
    security_patch_level,sku_csc_region_code,chrome_version_pairing,webview_version,
    client_hints,app_token_format,app_version_build_pairing,vendor_chipset_token,
    webview_marker_by_app
  ON device_catalog
  FOR EACH ROW EXECUTE FUNCTION sync_device_catalog_missing_queue();

INSERT INTO schema_migrations(version)
VALUES ('0011_device_catalog')
ON CONFLICT DO NOTHING;
