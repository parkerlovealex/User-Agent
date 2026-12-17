# api-anything pilot — NEXORA evidence collection (2026-12-16)

Tool: api-anything 0.7.0 (MIT), `npx -y api-anything`, Node v24.22.1. Free/local only. Low volume, pauses between calls.

## Per-site verdict

| Site                 | Bundled op | Learn (browser)                                              | Result                                                                                                                |
| -------------------- | ---------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| DeviceSpecifications | none       | ERR_TUNNEL_CONNECTION_FAILED                                 | **Blocked**: plain fetch returns bot checkbox wall (200, empty title, no specs). Browser learn cannot egress from VM. |
| PhoneDB              | none       | not attempted after reachability fail                        | **Blocked**: plain fetch connection fails (000) from VM, matches prior memory.                                        |
| GSMArena             | none       | browser learn blocked (VM Chromium proxy tunnel / SSL error) | **Works via HAR route**: curl capture → `add --har --html` → tier-1 plain-HTTP calls, no browser.                     |

Key finding: api-anything `learn` needs Chromium with internet; VM Chromium cannot egress (proxy tunnel failure). The `--har` route bypasses this: one curl-fetched page teaches the op, then calls run plain HTTP through proxy.

## GSMArena op taught

`gsmarena specs slug=<slug>` — items `#specs-list tr`, fields label/value/spec (`td.nfo@data-spec`). Saved `~/.api-anything/sites/gsmarena.json`. ~4s per call including npx startup.

## 10 sample devices

7/10 succeeded, 52–62 spec rows each, including model codes:

- google_pixel_9-13219 — models G2YBB, GUR25, G1B60; Tensor G4; 1080x2424 ~422ppi; Android 14→17
- google_pixel_7a-12170 — GWKK3, GHL1X, G0DZQ, G82U8; Tensor G2
- samsung_galaxy_s25-13610 — SM-S931B/U/U1/W/N/0/E variants; Snapdragon 8 Elite
- samsung_galaxy_s25_edge-13506 — SM-S937U/U1/B/0
- xiaomi_14t-13329 — 2406APNFAG; Dimensity 8300 Ultra
- xiaomi_15-13472 — 24129PN74G/I/C
- apple_iphone_17_air-13502 — iPhone18,4, A3517/A3260/A3518/A3516

3/10 failed `terminated` (xiaomi_15_pro, asus_rog_phone_9_pro, xiaomi_13_ultra), retry once also terminated — GSMArena rate limiting after ~8 rapid calls. Stopped per tool guidance.

Source URLs: https://www.gsmarena.com/<slug>.php per device above.

## Speed vs browser

~4s/device tier-1 JSON vs browser-task page reads (minutes, worker round-trip). Fields arrive structured by data-spec key: models, chipset, os, displaysize, displayresolution (ppi), internalmemory, year/status.

## Limits for verified evidence

GSMArena gives identity/specs/model-code corroboration only. It does NOT provide: observed UA, firmware Build.ID tuples, CSC/SKU assignment to a UA device, logical DPI/DPR (ppi ≠ DPI), authorized capture. Fixture-ready delta from this pilot: **0**. Terms/rate limits bind: ~8 calls then terminated; scale needs slow pacing, caching, and slug discovery first (opaque numeric IDs).

## Verdict

**Scale for specs/identity corroboration, with pacing** (HAR-taught tier-1 ops, cache results, ≥5s spacing, stop on terminated). **Not a verified-evidence source** — same-device capture gap unchanged. DeviceSpecifications/PhoneDB remain blocked from this VM regardless of tool.
