-- 2.8.0: seed popular social, messaging, media, map, productivity and store app links.
-- Every new row is a candidate, not a device-verified deep link. HTTPS app routes
-- provide a safe browser fallback; Viber's custom URI is explicitly not verified.

INSERT INTO smartlink_link_templates(
  template_id,name,category,mechanism,platforms,action,evidence_status,
  publication_status,enabled,source_url,policy_version
) VALUES
  ('snapchat-profile','Snapchat profile','social','web',ARRAY['all'],'Open a Snapchat profile','candidate','enabled',true,'https://help.snapchat.com/hc/en-us',2),
  ('instagram-profile','Instagram profile','social','web',ARRAY['all'],'Open an Instagram profile','candidate','enabled',true,'https://developers.facebook.com/docs/instagram-platform/',2),
  ('instagram-post','Instagram post','social','web',ARRAY['all'],'Open an Instagram post','candidate','enabled',true,'https://developers.facebook.com/docs/instagram-platform/',2),
  ('instagram-reel','Instagram reel','social','web',ARRAY['all'],'Open an Instagram reel','candidate','enabled',true,'https://developers.facebook.com/docs/instagram-platform/',2),
  ('facebook-profile','Facebook profile or page','social','web',ARRAY['all'],'Open a Facebook profile or page','candidate','enabled',true,'https://developers.facebook.com/docs/graph-api/',2),
  ('messenger-chat','Messenger chat','messaging','web',ARRAY['all'],'Open a Messenger conversation','candidate','enabled',true,'https://developers.facebook.com/docs/messenger-platform/',2),
  ('tiktok-profile','TikTok profile','social','web',ARRAY['all'],'Open a TikTok profile','candidate','enabled',true,'https://developers.tiktok.com/doc/',2),
  ('tiktok-video','TikTok video','media','web',ARRAY['all'],'Open a TikTok video','candidate','enabled',true,'https://developers.tiktok.com/doc/',2),
  ('x-profile','X profile','social','web',ARRAY['all'],'Open an X profile','candidate','enabled',true,'https://developer.x.com/en/docs',2),
  ('x-post','X post','social','web',ARRAY['all'],'Open an X post','candidate','enabled',true,'https://developer.x.com/en/docs',2),
  ('linkedin-profile','LinkedIn profile','social','web',ARRAY['all'],'Open a LinkedIn profile','candidate','enabled',true,'https://learn.microsoft.com/en-us/linkedin/',2),
  ('linkedin-company','LinkedIn company','social','web',ARRAY['all'],'Open a LinkedIn company page','candidate','enabled',true,'https://learn.microsoft.com/en-us/linkedin/',2),
  ('discord-user','Discord user','social','web',ARRAY['all'],'Open a Discord user profile','candidate','enabled',true,'https://discord.com/developers/docs/intro',2),
  ('discord-invite','Discord invite','messaging','web',ARRAY['all'],'Open a Discord server invite','candidate','enabled',true,'https://discord.com/developers/docs/resources/invite',2),
  ('reddit-profile','Reddit profile','social','web',ARRAY['all'],'Open a Reddit profile','candidate','enabled',true,'https://www.reddit.com/dev/api/',2),
  ('reddit-community','Reddit community','social','web',ARRAY['all'],'Open a Reddit community','candidate','enabled',true,'https://www.reddit.com/dev/api/',2),
  ('reddit-post','Reddit post','social','web',ARRAY['all'],'Open a Reddit post','candidate','enabled',true,'https://www.reddit.com/dev/api/',2),
  ('pinterest-profile','Pinterest profile','social','web',ARRAY['all'],'Open a Pinterest profile','candidate','enabled',true,'https://developers.pinterest.com/',2),
  ('pinterest-pin','Pinterest pin','media','web',ARRAY['all'],'Open a Pinterest pin','candidate','enabled',true,'https://developers.pinterest.com/',2),
  ('signal-chat','Signal chat link','messaging','web',ARRAY['all'],'Open a Signal share link','candidate','enabled',true,'https://support.signal.org/',2),
  ('viber-chat','Viber chat','messaging','custom_uri',ARRAY['all'],'Open a Viber chat','candidate','enabled',true,'https://developers.viber.com/docs/',2),
  ('netflix-title','Netflix title','media','web',ARRAY['all'],'Open a Netflix title','candidate','enabled',true,'https://help.netflix.com/',2),
  ('twitch-channel','Twitch channel','media','web',ARRAY['all'],'Open a Twitch channel','candidate','enabled',true,'https://dev.twitch.tv/docs/',2),
  ('soundcloud-profile','SoundCloud profile','media','web',ARRAY['all'],'Open a SoundCloud profile','candidate','enabled',true,'https://developers.soundcloud.com/docs/api/guide',2),
  ('soundcloud-track','SoundCloud track','media','web',ARRAY['all'],'Open a SoundCloud track','candidate','enabled',true,'https://developers.soundcloud.com/docs/api/guide',2),
  ('waze-navigation','Waze navigation','maps','web',ARRAY['android', 'ios'],'Navigate with Waze','candidate','enabled',true,'https://developers.google.com/waze/deeplinks',2),
  ('uber-destination','Uber destination','maps','web',ARRAY['android', 'ios'],'Set an Uber destination','candidate','enabled',true,'https://developer.uber.com/docs/riders/ride-requests/tutorials/deep-links/introduction',2),
  ('zoom-meeting','Zoom meeting','productivity','web',ARRAY['all'],'Join a Zoom meeting','candidate','enabled',true,'https://developers.zoom.us/docs/integrations/deep-links/',2),
  ('teams-chat','Microsoft Teams chat','productivity','web',ARRAY['all'],'Open a Teams chat','candidate','enabled',true,'https://learn.microsoft.com/en-us/microsoftteams/platform/concepts/build-and-test/deep-links',2),
  ('slack-channel','Slack channel','productivity','web',ARRAY['all'],'Open a Slack channel','candidate','enabled',true,'https://api.slack.com/reference/deep-linking',2),
  ('notion-page','Notion page','productivity','web',ARRAY['all'],'Open a Notion page','candidate','enabled',true,'https://developers.notion.com/',2),
  ('amazon-product','Amazon product','stores','web',ARRAY['all'],'Open an Amazon product','candidate','enabled',true,'https://www.amazon.com/',2),
  ('steam-app','Steam app','stores','web',ARRAY['all'],'Open a Steam store app','candidate','enabled',true,'https://partner.steamgames.com/doc/webapi_overview',2),
  ('steam-profile','Steam profile','social','web',ARRAY['all'],'Open a Steam profile','candidate','enabled',true,'https://partner.steamgames.com/doc/webapi_overview',2),
  ('facebook-post','Facebook post','social','web',ARRAY['all'],'Open a Facebook post','candidate','enabled',true,'https://developers.facebook.com/docs/graph-api/',2)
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
VALUES ('0018_add_popular_app_link_templates')
ON CONFLICT DO NOTHING;
