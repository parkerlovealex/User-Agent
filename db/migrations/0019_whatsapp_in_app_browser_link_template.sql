-- 2.8.0 follow-up: add the documented WhatsApp click-to-chat handoff for sharing HTTPS links.
-- This does not force an arbitrary URL into WhatsApp's in-app browser. A user selects
-- a contact and sends the prefilled HTTPS link; the recipient may open it in WhatsApp.
-- The source catalogue labels this route fallback-only and stores the original HTTPS URL
-- as the safe website fallback.

INSERT INTO smartlink_link_templates(
  template_id,name,category,mechanism,platforms,action,evidence_status,
  publication_status,enabled,source_url,policy_version
) VALUES
  ('whatsapp-in-app-browser','WhatsApp in-app browser','browser','web',ARRAY['all'],'Share destination through WhatsApp','candidate','enabled',true,'https://faq.whatsapp.com/5913398998672934/',2)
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
VALUES ('0019_whatsapp_in_app_browser_link_template')
ON CONFLICT DO NOTHING;
