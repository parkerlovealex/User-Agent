# Bulk Operations guide — 2.4.0 Stage B checkpoint

Stage B adds owner-authenticated bulk URL import jobs to the existing **Bulk Operations** page. The earlier Smartlinks bulk editor remains available for up to 100 selected links and supports activate/deactivate, archive/recycle/restore, favourite/pin and field edits.

## Input formats

- Paste one HTTP(S) URL per line, or upload a `.csv` / `.xlsx` file.
- CSV/XLSX headers: required `destination_url` (aliases: `destination`, `url`, `long_url`); optional `slug`/`alias`/`custom_slug`, `description`/`internal_description`/`name`, and `tags`. Tags may be separated by commas or semicolons.
- CSV/XLSX upload limit: 2 MB. Maximum: 5,000 data rows. XLSX uses the first worksheet only. Macro-enabled files, formulas, unsafe ZIP paths, unsupported compression and files expanding beyond 8 MB are rejected. Formula cells are never evaluated.
- Custom aliases follow the existing 4–7 ASCII alphanumeric rule and are revalidated at processing time. Automatic aliases retain the existing exact four-character restricted alphabet.

## Job lifecycle

1. Preview the pasted rows or uploaded workbook. The preview reports total rows, obvious invalid URLs and duplicate rows.
2. Submit to create an owner-scoped job. The client reuses one idempotency key on a retry of the same submission; the server stores a SHA-256 request hash and rejects reuse of that key with different content.
3. Processing runs in batches of ten rows. Each worker claims a two-minute lease; abandoned `processing` rows are reclaimed after the lease expires. The admin page advances at most twenty chunks per UI run and provides **Continue processing** for larger jobs.
4. Job status and progress expose queued/running/completed/failed/cancelled, processed/created/failed counts and row-status breakdowns.
5. **Cancel job** stops further claims. Rows already created remain created; pending rows remain available for retry. **Retry transient failures** requeues failed, alias-unavailable, interrupted and pending rows. Invalid rows require correction and a new import.
6. **Export failed rows CSV** includes invalid, duplicate, alias-unavailable and failed rows. Cells beginning with spreadsheet formula characters are prefixed to reduce CSV formula injection risk.

## Idempotency and limits

- A unique database key on `(bulk_job_id, bulk_row_number)` binds one created short link to its source row. A retry after a worker interruption returns the same short link rather than creating a second one.
- A per-job worker lease prevents two admin requests from processing the same job concurrently.
- Duplicate destinations within an import and destinations already present in the active link set are reported rather than silently duplicated.
- Imports are administrator-only; there is no anonymous bulk-create endpoint.
- Job rows store parsed row values, not uploaded file bytes. Jobs have a 90-day metadata expiry field for later retention cleanup.

## Current checkpoint limitations

The UI drives bounded worker chunks while the admin page is open; this is not yet a separately deployed queue/cron worker. A timed-out worker is recoverable after its lease expires. Full background scheduling, external queue integration and long-term cleanup execution remain later release work.
