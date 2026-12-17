-- 3.0.0: honest WhatsApp share-link naming and app-link routing metadata compatibility.
-- Seed the new key first, migrate existing foreign-key references, then retire the old key.
INSERT INTO smartlink_link_templates(
  template_id,name,category,mechanism,platforms,action,evidence_status,
  publication_status,enabled,source_url,policy_version
) VALUES (
  'whatsapp-share-link','WhatsApp share link','messaging','web',ARRAY['all'],
  'Share a destination through WhatsApp','candidate','enabled',true,
  'https://faq.whatsapp.com/5913398998672934/',2
)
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

UPDATE smartlinks
SET template_id='whatsapp-share-link', updated_at=now()
WHERE template_id='whatsapp-in-app-browser';

DELETE FROM smartlink_link_templates
WHERE template_id='whatsapp-in-app-browser';

INSERT INTO schema_migrations(version)
VALUES ('0021_whatsapp_share_link_naming_and_app_links')
ON CONFLICT DO NOTHING;
