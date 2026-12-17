# Upgrade guide — 2.4.0 final18 to CPA Smartlink 2.5.0 Stages 1–3

1. Keep the supplied 2.4.0 final18 archive and a restorable database backup.
2. Review migrations `0011_device_catalog.sql`, `0012_device_research_matching.sql` and `0013_admin_audit_action_union.sql`. Do not edit or rerun already-applied migration files.
3. Use a disposable PostgreSQL 16 branch. Install dependencies using Node.js 22.22.2+ and npm 10.9+.
4. Run `npm ci`, configure the disposable database URLs, then run `npm run db:migrate`.
5. Verify ledger entries `0011_device_catalog`, `0012_device_research_matching` and `0013_admin_audit_action_union`.
6. Verify `deep_ua_signals`, `device_catalog`, capture bindings, missing queue, research source/cache/candidate/history tables and signal-match table.
7. Run `npm run check`, `npm run build`, `npm run test:device-research`, `npm run test:local` and the full Playwright suite.
8. Verify a consented Android UA with an exact model-code token creates one catalog row and strict capture binding. Verify declined and server-only rows keep `deep_ua_signals={}` and cannot create catalog bindings.
9. Verify the seven-section Admin page and each JSON/CSV section export.
10. Verify the research source is robots-checked, pauses if disallowed, and does not fetch non-allowlisted URLs. Configure `DEVICE_RESEARCH_CONTACT_URL` to a public HTTPS contact page before enabling it.
11. Verify candidate fields remain candidate-grade after acceptance, source URLs/dates are retained, and different existing values are not overwritten.
12. Verify signal matching uses repeated accepted observations, ignores visitor-only catalog values, flags conflicts for review and never auto-merges or writes specifications.
13. Do not deploy or migrate production until Karn independently audits and approves the package.

Migrations 0011, 0012 and 0013 are forward-only. Migration 0013 restores the cumulative administrator audit action vocabulary (including historical MFA, session, security, quarantine and deletion-request actions) while adding the Stage 2/3 review actions; it preserves existing audit rows and also repairs databases that already applied 0012. They do not alter migrations 0001–0010, existing retention settings, historical expiry dates, the three-second notice revision or historical visitor rows. Migration 0012 adds operational research and review tables; it does not seed device records or specifications. English Wikipedia is configured as a secondary candidate source, but current robots rules disallow its required REST paths and the worker will block it before page-data requests. Wikidata and GSMArena adapters are not enabled. TechAPI remains a possible free alternative, pending owner approval of CC BY-SA 4.0 share-alike obligations.
