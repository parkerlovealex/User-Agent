-- 3.0.0: persist owner-confirmed app/content metadata; routes remain derived from allowlists.
ALTER TABLE smartlinks
  ADD COLUMN IF NOT EXISTS app_link_app varchar(64),
  ADD COLUMN IF NOT EXISTS app_link_content_type varchar(64),
  ADD COLUMN IF NOT EXISTS app_link_content_id varchar(256);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname='smartlinks_app_link_metadata_shape_check'
      AND conrelid='smartlinks'::regclass
  ) THEN
    ALTER TABLE smartlinks
      ADD CONSTRAINT smartlinks_app_link_metadata_shape_check
      CHECK (
        (app_link_app IS NULL OR app_link_app ~ '^[a-z0-9-]{1,64}$') AND
        (app_link_content_type IS NULL OR app_link_content_type ~ '^[a-z0-9-]{1,64}$') AND
        (app_link_content_id IS NULL OR length(app_link_content_id) <= 256)
      );
  END IF;
END $$;

INSERT INTO schema_migrations(version)
VALUES ('0022_smartlink_app_link_metadata')
ON CONFLICT DO NOTHING;
