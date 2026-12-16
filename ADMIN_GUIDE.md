# Admin guide — 2.4.0 Stage B checkpoint

The existing admin application is extended in place; there is no second console. The Smartlinks page now has **Active**, **Archived** and **Recycle Bin** views. Each link card shows separate notice-opening, completed-visit and cancelled-visit counters and contains an expandable **Lifecycle, access & history** editor.

## Lifecycle settings

- **Expiration:** set a date/time in the selected IANA timezone, an optional visitor message and an optional HTTP(S) expired-link destination. Expired links are rejected server-side and never redirect to their original destination. The first observed expiry is recorded in lifecycle history; the authorized retention cron also marks expirations.
- **Schedule:** set start and end date/time with an IANA timezone. Before start the visitor sees a scheduled message; after end the link is expired. The browser clock is not trusted for enforcement.
- **Usage caps:** maximum total notice-page openings and maximum completed visits are separate atomic caps. A notice opening includes a later cancellation. Completed visits count only when the three-second notice completes and a full-browser or server-only record commits. Explicit Cancel / Go back is counted separately; tab close sends nothing and is not counted.
- **Password:** enter a new 8–128 character password or remove the current one. Only a scrypt hash is stored. Visitors must unlock before seeing the destination domain or the existing three-second notice. Attempts are rate-limited per link/client.
- **Single-use:** the first completed visit redeems the link. A cancelled opening does not redeem it. Concurrent completions are serialized by a database row lock and conditional update.
- **Folders/tags:** enter a folder name to create or assign it; comma-separated tags are normalized and created as needed. Private notes are admin-only. Favourite and pin controls are available in the editor.

## Archive, recycle and revisions

- **Archive** removes a link from public resolution without deleting it. Restore it from the Archived view.
- **Move to recycle bin** also stops public resolution. Restore it from Recycle Bin or permanently delete it there after confirmation.
- The existing explicit **Delete** action remains a permanent delete for compatibility and still removes the link's visit records.
- **Duplicate** creates an inactive admin-created copy with a new random slug and reset usage/single-use state.
- Destination changes create revision rows with previous/new destination, revision number, actor, timestamp and optional reason. Rollback restores a prior destination as a new revision; old visit evidence is not rewritten and pending opening tokens are invalidated.

## Bulk management

Select links using the checkboxes, then use the Bulk management panel. Supported actions include activate/deactivate, archive/recycle/restore, favourite/unfavourite and pin/unpin. Bulk field edits include status, expiration, visit caps, single-use, favourites, pinning, folder and tags. Each request is bounded to 100 selected links.

## Release status

Stage B adds QR Studio and resumable bulk CSV/XLSX import. Remaining work includes remote URL tools with SSRF protection, the remaining Security Center workflows, dashboard metrics, screenshots and full dependency-backed verification. This remains an audit checkpoint; do not deploy.


## Stage B admin pages

- **Bulk Operations:** preview pasted URLs or CSV/XLSX, create an idempotent import job, advance bounded batches, view progress, cancel, retry transient failures and export failed rows as CSV. See `BULK_OPERATIONS_GUIDE.md`.
- **QR Studio:** select an active Smartlink, customize its dynamic QR, save style metadata, download PNG/SVG/JPG/PDF, and export up to 50 selected SVG QR codes in one ZIP. Uploaded logo files remain local to the browser. See `QR_STUDIO_GUIDE.md`.

## Stage D dashboard operations metrics

The dashboard retains the original 16 activity cards and adds a separate Platform operations group: expired and archived links, completed visits, QR-attributed completed visits, QR creations/downloads, public creations today, bulk-import jobs/in-progress jobs, suspicious or quarantined links, 90-day security events, current database connectivity and database size. Cancelled visits remain separate and are not included in completed-visit counts.
