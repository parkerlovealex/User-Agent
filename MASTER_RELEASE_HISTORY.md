# Master release history — CPA Smartlink Device Intelligence

| Release | Baseline             | Scope                                                                                                                                               | Status                                                                                                          |
| ------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 2.1.0   | Original source      | Consent-based Smartlinks, v1 fingerprinting, trust assessment and admin console.                                                                    | Superseded by audited 2.2.0 baseline.                                                                           |
| 2.2.0   | 2.1.0                | Advanced consented observations, Vercel metadata, Fingerprint v2 shadow comparison, trust-v2.0, admin/export updates and migration 0006.            | Muse APPROVED after independent PostgreSQL 16, build, check, 58/58 suite, browser matrix and screenshot audit.  |
| 2.3.0   | Muse-audited 2.2.0   | Public homepage, account-free URL shortener, root-domain slugs, unified consent flow, abuse review, admin/dashboard integration and migration 0007. | Muse-approved and deployed by owner; SHA-256 of the deployed final archive recorded in the 2.3.1 upgrade guide. |
| 2.3.1   | Owner-deployed 2.3.0 | Custom aliases accept 4–7 ASCII letters or numbers; automatic slug rules and all other behavior preserved; migration 0008.                          | Packaged for Muse re-audit; no deployment performed in this correction round.                                   |

## Deployment record

Owner reports that 2.3.0 is deployed and live. The 2.3.1 correction work did not access or modify production, GitHub, Vercel or Neon. Muse retains deployment authority after audit.
