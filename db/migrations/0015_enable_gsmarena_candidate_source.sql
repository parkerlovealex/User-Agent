-- 2.6.0 owner-approved activation of the GSMArena candidate-only source.
-- Re-check robots.txt before the first device-page request. The worker still disables
-- the source automatically on robots denial, excessive Crawl-delay, or termination.
-- Preserve stricter existing pacing and any tighter administrator-configured budgets.

UPDATE device_research_sources
SET enabled = true,
    source_status = 'active',
    robots_allowed = NULL,
    robots_checked_at = NULL,
    robots_policy_text = NULL,
    min_interval_seconds = greatest(min_interval_seconds, 15),
    hourly_budget = least(hourly_budget, 4),
    daily_budget = least(daily_budget, 8),
    last_error = NULL,
    updated_at = now()
WHERE source_key = 'gsmarena';

INSERT INTO schema_migrations(version)
VALUES ('0015_enable_gsmarena_candidate_source')
ON CONFLICT DO NOTHING;
