-- 2.7.1: reconcile the complete documented public Link Generator catalogue.
-- This one-time migration repairs installations where 0016's INSERT-only seed
-- left templates missing or disabled. Later administrator changes remain intact
-- because the migration ledger prevents this seed from running again.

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
ON CONFLICT (template_id) DO UPDATE SET
  name=EXCLUDED.name,
  category=EXCLUDED.category,
  mechanism=EXCLUDED.mechanism,
  platforms=EXCLUDED.platforms,
  action=EXCLUDED.action,
  evidence_status=EXCLUDED.evidence_status,
  publication_status=EXCLUDED.publication_status,
  enabled=EXCLUDED.enabled,
  source_url=EXCLUDED.source_url,
  policy_version=EXCLUDED.policy_version,
  updated_at=now();

INSERT INTO schema_migrations(version)
VALUES ('0017_reconcile_public_link_templates')
ON CONFLICT DO NOTHING;
