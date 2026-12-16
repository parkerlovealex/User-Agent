# Deployment guide — 2.4.0 Stage B checkpoint

**Do not deploy this checkpoint.** Stage B is a code-review ZIP only. The lifecycle migration has not been executed against PostgreSQL 16 in this environment, and the full 2.4.0 master order remains incomplete.

Before any future deployment:

1. Install with the declared Node version (>=22.22.2) and supported npm version.
2. Run full lint, semantic typecheck, formatting, Stylelint, build and Playwright suites.
3. Run fresh-install and populated 2.3.2 upgrade tests on disposable PostgreSQL 16 databases.
4. Complete remote URL tools with SSRF protection, remaining Security Center workflows, dashboard metrics and screenshots.
5. Review privacy/security documentation and verify the exact three-second notice behavior.
6. Obtain explicit owner approval for the exact archive, migration and deployment plan.

No production credentials are included. No production GitHub, Vercel, Neon, DNS or live Smartlink changes were performed for Stage B. Do not apply migration 0010 to production before independent audit and owner approval.
