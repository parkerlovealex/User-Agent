-- 2.7.0: additive universal-link metadata and an explicit, revocable template allowlist.
-- Existing destinations remain byte-for-byte unchanged and are classified as ordinary web links.

CREATE TABLE smartlink_link_templates (
  template_id varchar(120) PRIMARY KEY,
  name varchar(120) NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  category varchar(32) NOT NULL CHECK (category IN (
    'browser','email','social','messaging','phone','maps','media','productivity','stores','other'
  )),
  mechanism varchar(32) NOT NULL CHECK (mechanism IN (
    'web','android_intent','custom_uri','system_uri'
  )),
  platforms text[] NOT NULL CHECK (cardinality(platforms) > 0),
  action varchar(120) NOT NULL,
  evidence_status text NOT NULL CHECK (evidence_status IN (
    'documented','candidate','verified_device','native_only','deprecated'
  )),
  publication_status text NOT NULL DEFAULT 'research_only' CHECK (publication_status IN (
    'enabled','research_only','blocked'
  )),
  enabled boolean NOT NULL DEFAULT false,
  source_url text,
  last_reviewed_at timestamptz,
  device_tests jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(device_tests)='array'),
  catalog_revision integer NOT NULL DEFAULT 1 CHECK (catalog_revision > 0),
  policy_version integer NOT NULL DEFAULT 1 CHECK (policy_version > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO smartlink_link_templates(
  template_id,name,category,mechanism,platforms,action,evidence_status,
  publication_status,enabled,source_url,policy_version
) VALUES
  ('website','Website','browser','web',ARRAY['all'],'Open website','documented','enabled',true,'https://www.iana.org/assignments/uri-schemes/uri-schemes.xhtml',1),
  ('android-browser-intent','Android browser','browser','android_intent',ARRAY['android'],'Open website in a browser','documented','enabled',true,'https://developer.chrome.com/docs/android/intents',1),
  ('ios-chrome','Chrome for iOS','browser','custom_uri',ARRAY['ios'],'Open HTTPS page in Chrome','documented','enabled',true,'https://chromium.googlesource.com/chromium/src/+/HEAD/docs/ios/opening_links_in_chrome.md',1),
  ('email-compose','Email','email','system_uri',ARRAY['all'],'Compose an email','documented','enabled',true,'https://www.rfc-editor.org/rfc/rfc6068',1),
  ('phone-dialer','Phone dialer','phone','system_uri',ARRAY['all'],'Open dialer','documented','enabled',true,'https://www.rfc-editor.org/rfc/rfc3966',1),
  ('sms-compose','SMS','messaging','system_uri',ARRAY['all'],'Compose an SMS','documented','enabled',true,'https://www.rfc-editor.org/rfc/rfc5724',1),
  ('whatsapp-chat','WhatsApp','messaging','web',ARRAY['all'],'Open a WhatsApp chat','documented','enabled',true,'https://faq.whatsapp.com/',1),
  ('telegram-profile','Telegram profile','social','web',ARRAY['all'],'Open public profile','documented','enabled',true,'https://core.telegram.org/api/links',1),
  ('telegram-native','Telegram app','messaging','custom_uri',ARRAY['android','ios'],'Open public profile in Telegram','documented','enabled',true,'https://core.telegram.org/api/links',1),
  ('google-maps-search','Google Maps','maps','web',ARRAY['all'],'Search for a place','documented','enabled',true,'https://developers.google.com/maps/documentation/urls/get-started',1),
  ('android-geo','Android map coordinates','maps','system_uri',ARRAY['android'],'Open coordinates in a map app','documented','enabled',true,'https://www.rfc-editor.org/rfc/rfc5870',1),
  ('apple-maps-search','Apple Maps','maps','web',ARRAY['all'],'Search for a place','documented','enabled',true,'https://developer.apple.com/library/archive/featuredarticles/iPhoneURLScheme_Reference/MapLinks/MapLinks.html',1),
  ('spotify-track','Spotify track','media','custom_uri',ARRAY['all'],'Open a track','documented','enabled',true,'https://developer.spotify.com/documentation/uri',1),
  ('youtube-video','YouTube video','media','web',ARRAY['all'],'Open a public video','documented','enabled',true,'https://developers.google.com/youtube/v3/docs/videos',1),
  ('play-store-listing','Google Play listing','stores','system_uri',ARRAY['android'],'Open app listing','documented','enabled',true,'https://developer.android.com/distribute/marketing-tools/linking-to-google-play',1),
  ('app-store-listing','Apple App Store','stores','system_uri',ARRAY['ios','macos'],'Open app listing','documented','enabled',true,'https://developer.apple.com/documentation/storekit',1)
ON CONFLICT(template_id) DO NOTHING;

ALTER TABLE smartlinks
  DROP CONSTRAINT IF EXISTS smartlinks_destination_url_check,
  ADD COLUMN destination_type text NOT NULL DEFAULT 'web'
    CHECK (destination_type IN ('web','android_intent','custom_uri','system_uri')),
  ADD COLUMN destination_scheme varchar(32) NOT NULL DEFAULT 'https'
    CHECK (destination_scheme ~ '^[a-z][a-z0-9+.-]{0,31}$'),
  ADD COLUMN target_platform text
    CHECK (target_platform IS NULL OR target_platform IN ('android','ios','windows','macos','linux','all')),
  ADD COLUMN template_id varchar(120)
    REFERENCES smartlink_link_templates(template_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD COLUMN external_fallback_url text
    CHECK (external_fallback_url IS NULL OR (
      external_fallback_url ~ '^https://' AND length(external_fallback_url) <= 2048
    )),
  ADD COLUMN policy_version integer NOT NULL DEFAULT 1
    CHECK (policy_version > 0),
  ADD CONSTRAINT smartlinks_destination_url_length_check
    CHECK (length(destination_url) BETWEEN 1 AND 4096);

UPDATE smartlinks
SET destination_scheme=lower(split_part(destination_url,':',1)),
    destination_type='web',
    policy_version=1;

CREATE INDEX smartlinks_destination_type_idx
  ON smartlinks(destination_type,destination_scheme,created_at DESC);
CREATE INDEX smartlink_link_templates_public_idx
  ON smartlink_link_templates(enabled,publication_status,category,template_id);

INSERT INTO schema_migrations(version)
VALUES ('0016_universal_link_destinations')
ON CONFLICT DO NOTHING;
