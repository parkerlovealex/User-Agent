-- Move historical data in place. Its original foreign keys, indexes and expiry survive.
CREATE SCHEMA ua_retired;
REVOKE ALL ON SCHEMA ua_retired FROM PUBLIC;
ALTER TABLE public.visitor_sessions SET SCHEMA ua_retired;
ALTER TABLE public.consent_records SET SCHEMA ua_retired;
ALTER TABLE public.page_views SET SCHEMA ua_retired;
ALTER TABLE public.ip_intelligence_cache SET SCHEMA ua_retired;

CREATE FUNCTION public.purge_retired_checker_data() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $body$
BEGIN
  PERFORM pg_advisory_xact_lock(193742, 4);
  IF to_regclass('ua_retired.visitor_sessions') IS NULL THEN RETURN; END IF;
  LOCK TABLE ua_retired.page_views, ua_retired.consent_records,
             ua_retired.ip_intelligence_cache, ua_retired.visitor_sessions IN SHARE ROW EXCLUSIVE MODE;
  DELETE FROM ua_retired.page_views WHERE expires_at <= now();
  DELETE FROM ua_retired.consent_records WHERE expires_at <= now();
  DELETE FROM ua_retired.ip_intelligence_cache WHERE expires_at <= now();
  DELETE FROM ua_retired.visitor_sessions s WHERE s.expires_at <= now()
    AND NOT EXISTS (SELECT FROM ua_retired.page_views p WHERE p.session_id = s.id)
    AND NOT EXISTS (SELECT FROM ua_retired.consent_records c WHERE c.session_id = s.id);
  IF NOT EXISTS (SELECT FROM ua_retired.visitor_sessions)
     AND NOT EXISTS (SELECT FROM ua_retired.ip_intelligence_cache) THEN
    DROP TABLE ua_retired.page_views, ua_retired.consent_records,
               ua_retired.ip_intelligence_cache, ua_retired.visitor_sessions;
    DROP SCHEMA ua_retired;
  END IF;
END
$body$;
REVOKE ALL ON FUNCTION public.purge_retired_checker_data() FROM PUBLIC;
SELECT public.purge_retired_checker_data();
