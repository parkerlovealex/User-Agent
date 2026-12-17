-- 2.5.0 audit repair: restore the cumulative administrator action vocabulary.
-- 0012_device_research_matching replaced this CHECK with a subset and accidentally
-- removed historical 2.4.0 security/MFA/deletion actions. This forward-only migration
-- repairs both fresh installs and databases that already recorded migration 0012.
-- Existing audit rows are preserved; the constraint only governs accepted action values.

ALTER TABLE admin_audit_events
  DROP CONSTRAINT admin_audit_events_action_check,
  ADD CONSTRAINT admin_audit_events_action_check CHECK (action IN (
    'login_success',
    'login_failure',
    'logout',
    'record_deleted',
    'abuse_report_reviewed',
    'abuse_report_dismissed',
    'smartlink_disabled_for_abuse',
    'bulk_import_job_created',
    'bulk_import_job_cancelled',
    'bulk_import_job_retried',
    'domain_blocked',
    'domain_unblocked',
    'domain_allowed',
    'domain_allow_removed',
    'security_check_run',
    'quarantine_restored',
    'quarantine_disabled',
    'quarantine_deleted',
    'mfa_enabled',
    'mfa_disabled',
    'session_revoked',
    'sessions_revoked',
    'deletion_request_created',
    'deletion_request_verified',
    'deletion_request_completed',
    'deletion_request_rejected',
    'device_research_reviewed',
    'device_signal_reviewed',
    'device_research_source_changed'
  ));

INSERT INTO schema_migrations(version)
VALUES ('0013_admin_audit_action_union')
ON CONFLICT DO NOTHING;
