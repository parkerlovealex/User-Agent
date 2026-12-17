# Admin guide — CPA Smartlink 3.0.1

## App/content link shortener

- Paste a public HTTP(S) app/content URL into **Destination URL**. Detection resolves only recognized short hosts, then shows the detected app, content type and canonical HTTPS URL. The extracted content ID is stored internally, not displayed.
- Use **Content type** to correct the detected classification before saving. **Website only — no app route** disables app-specific routing; **Unclassified** retains a recognized app host/package while clearly marking the content type as unclassified.
- Unknown hosts remain plain canonical HTTPS Smartlinks. The system does not guess an app, package or custom scheme.
- Android intent URLs and package identifiers are derived internally from the static allowlist and are never displayed in owner/visitor copy. iOS uses the canonical HTTPS URL, which opens the app as a Universal Link only where the app/OS association supports it; no unverified custom scheme fallback is enabled.
- Known short hosts are expanded over HTTPS with a strict redirect limit, timeout, loop detection, credential rejection and per-hop public-DNS validation/pinning. If expansion fails, the original canonical HTTPS link is retained and the owner sees a notice.
- WhatsApp is labeled **WhatsApp share link**. It detects a share/click-to-chat URL only; it does not detect or control WhatsApp's in-app browser.

## Visitor opening notice

- Visitors see three real choices: **Open in app**, **Open in browser**, and **Cancel**. The app option is a direct tap/keyboard-activated link; the browser option opens the canonical HTTPS URL; some in-app webviews may keep it in the same view, so visitors can use the host app's menu if they need to switch browsers. Cancel returns home without launching or recording a visit.
- The three-second countdown automatically navigates to the validated destination without optional collection. Manual open choices retain the disclosed consent gate. The countdown pauses while the page is hidden and respects reduced-motion preferences.
- With JavaScript disabled, the static HTTPS browser choice and Cancel remain available; there is no meta-refresh or automatic redirect.
- Universal/App Links may be suppressed by in-app webviews or redirect contexts. The application does not try to force an exit from an in-app browser; visitors can use the browser choice or the host application's own browser controls.

## Device research source status

- TechAPI was introduced in 2.9.0 and remains **disabled by default** in 3.0.0. It uses fixed-host static JSON and no API key. An administrator must explicitly enable it after reviewing the CC BY-SA 4.0 attribution/share-alike obligations.
- The 3.0.0 TechAPI type-completeness fix remains in place: `ResearchSourceKey` includes `techapi` and source registries are checked for completeness.

---

## Historical admin guide — 2.6.0 and earlier

## Device Catalog research and signal review

- Open **Admin → Device Catalog → Research & signal review** to inspect the queue, source status, candidates and signal matches.
- Source rows display enabled/paused status, robots status/check time, hourly and daily request use, minimum request interval and last error.
- Wikipedia remains configured but is subject to the live robots.txt check.
- Wikidata uses exact model-number P13351 matching. A GSMArena target is created only when a single exact Wikidata item includes P4723.
- GSMArena ships enabled under owner approval. It uses fixed `model-<id>` locators, a 15-second minimum interval, 4 requests/hour and 8/day. Before every first page fetch after cache expiry, the worker checks robots.txt. A robots denial, excessive Crawl-delay or termination blocks the source automatically. Exact model-code matching in the page's `models` row is mandatory.
- Research candidates are not verified catalog values. Review each field's source URL, source date (when published), source license (when known), grade and extraction note before accepting or rejecting.
- A source denied by robots is paused. An administrator may retry a robots-blocked source only after the 24-hour policy cache expires; re-enabling clears the stale policy and the worker fetches robots.txt again before any data request.
- The batch button processes at most three model codes serially, within a 42-second budget. Unfinished work is deferred.
- Stage 3 signal matches show corroboration, ambiguity and conflicts. They do not prove physical identity, merge model codes or write catalog values.

---

# Historical admin guide — 2.4.0 Stage B checkpoint

The existing admin application is extended in place; there is no second console. The Smartlinks page now has **Active**, **Archived** and **Recycle Bin** views. Each link card shows completed-countdown, completed-visit and retained cancellation counters and contains an expandable **Lifecycle, access & history** editor.

## Lifecycle settings

- **Expiration:** set a date/time in the selected IANA timezone, an optional visitor message and an optional HTTP(S) expired-link destination. Expired links are rejected server-side and never redirect to their original destination. The first observed expiry is recorded in lifecycle history; the authorized retention cron also marks expirations.
- **Schedule:** set start and end date/time with an IANA timezone. Before start the visitor sees a scheduled message; after end the link is expired. The browser clock is not trusted for enforcement.
- **Usage caps:** maximum completed countdowns and maximum completed visits are separate atomic caps. A pre-countdown Cancel / Go back or passive close is local-only: it sends no request and does not increment counters or create a visit/cancellation row. The countdown cap increments only after the notice completes; completed visits count when a full-browser or server-only record commits. Retained cancellation counts may include legacy or direct API decline records.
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

The dashboard retains the original 16 activity cards and adds a separate Platform operations group: expired and archived links, completed visits, QR-attributed completed visits, QR creations/downloads, public creations today, bulk-import jobs/in-progress jobs, suspicious or quarantined links, 90-day security events, current database connectivity and database size. Legacy/direct API decline records remain separate and are not included in completed-visit counts; the current pre-countdown Cancel / Go back and tab-close paths are unrecorded.

## 2.6.0 Research source controls

- GSMArena ships enabled under owner approval with a 15-second minimum interval, 4 requests/hour and 8/day. It uses only a fixed P4723-derived `model-<id>` target and requires an exact model-code token match in the page's `models` row.
- The enabled flag is not a robots bypass: before the first device-page request after policy expiry, the worker checks `https://www.gsmarena.com/robots.txt` and the exact target path. Robots denial, excessive Crawl-delay, 403 or termination automatically blocks/cools down the source.
- Migration 0015 upgrades databases that had already applied the earlier paused 2.6.0 candidate. It clears stale robots policy for a fresh check and preserves stricter administrator pacing and budgets.
- The research-source migration test expects all four sources in lexical order: `gsmarena`, `techapi`, `wikidata_wdqs`, `wikipedia_en`.

## 2.5.0 Device Catalog research and signal review

Open **Device Catalog → Research & signal review** from the sidebar or the Device Catalog page.

### Background research queue

- The queue is populated by the existing missing-field trigger. It shows pending, running, retrying, completed and blocked work.
- The scheduled worker runs daily at 04:00 UTC and handles at most two model codes per run. **Run one slow batch** processes one bounded batch immediately.
- English Wikipedia is configured as a secondary candidate source, but current `en.wikipedia.org/robots.txt` disallows the required `/w/rest.php/v1/` endpoints. The worker blocks it before fetching page data. Wikidata is active subject to its own policy. GSMArena remains a candidate-only source. TechAPI was introduced in 2.9.0 and remains disabled by default in 3.0.0; it requires an administrator to explicitly Resume it after reviewing the CC BY-SA 4.0 attribution/share-alike obligations.
- The worker checks robots.txt for both API paths, uses a fixed HTTPS host/path allowlist, revalidates redirects and uses the existing DNS/public-IP pinning fetcher. It does not accept arbitrary URLs.
- Existing web sources retain their per-host spacing, robots checks and budgets. TechAPI uses a fixed-host JSON fetcher, 5-second minimum spacing, six requests/hour and twelve/day; its four static collections are cached for 30 days, with stale validated-cache fallback and Retry-After/backoff. No TechAPI request is made while its admin toggle is disabled.
- Configure `DEVICE_RESEARCH_CONTACT_URL` to a public HTTPS contact page, or ensure `NEXT_PUBLIC_SITE_URL` is public HTTPS, before enabling the source. The worker's User-Agent includes that contact URL.

### Candidate field review

- Each candidate field shows its model code, field, extracted value, source page, source revision date when supplied, license and extraction note.
- **Accept candidate** writes only that field, preserves its source evidence and keeps its grade `candidate`.
- **Reject** marks only that field rejected.
- A different existing catalog value is never overwritten. The review action returns a conflict and leaves both source and catalog evidence available for further manual investigation.
- No exact source match or no explicit labeled field means the catalog field stays empty. Do not infer facts from model suffixes or nearby models.

### Hardware signal consistency

- The matcher aggregates repeated consented full-browser observations only and requires exact User-Agent model-code provenance.
- It compares GPU renderer, logical CPU concurrency, coarse browser RAM bucket and estimated screen dimensions against source-backed catalog values.
- It excludes browser-only catalog values without an external source URL. Estimated screen values are not treated as confirmed manufacturer resolution.
- `corroborated` means at least two independent exact-compatible signal groups; it is not identity proof. Any incompatible signal creates a `needs_review` item.
- CPU logical/physical core differences, RAM bucket caps, WebGL masking/translation and display scaling are shown as caveats.
- **Acknowledge** records that an admin reviewed the consistency evidence. **Ignore** dismisses that review item. Neither action changes catalog specifications or merges model codes.

### Source control

- Admins can pause or resume the configured source.
- A source disallowed by robots.txt is disabled and cannot be resumed through the UI. Do not bypass robots policy.

## TechAPI device research (introduced in 2.9.0; retained in 3.0.0)

1. Apply the forward-only migration with `npm run db:migrate` after backing up the database.
2. Open **Admin → Device catalog → Research & review**.
3. Under **Public research sources**, find **TechAPI (static smartphones, SoC and GPU data; CC-BY-SA 4.0)**.
4. Select **Resume** to enable it. It is disabled by default and performs no requests until enabled. Select **Pause** to disable it.
5. Check its enabled/paused state, last request, last successful fetch, cached collection count (0–4), request budget and any last error in the source table.
6. Run a slow batch or let the existing scheduled research worker process queued model codes. TechAPI creates candidate-grade proposals only; review each field in the candidate table before it enters the catalog.

TechAPI uses no API key. It is restricted to the fixed `gettechapi.github.io` static JSON host. Its smartphone, SoC and GPU collection caches live for 30 days. The source is paced at 5 seconds minimum, 6 requests/hour and 12/day. Attribution: [Data from TechAPI](https://github.com/GetTechAPI/TechAPI), CC BY-SA 4.0. See the privacy page and research page for the public/admin attribution wording.
