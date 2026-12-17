# QR Studio guide — 2.4.0 Stage B checkpoint

Stage B adds a working local QR encoder, customization preview and file exports. The admin **QR Studio** page lists active, non-archived Smartlinks. The public shortener result also displays a default QR code immediately after a short URL is created.

## Dynamic QR behavior

QR payloads encode the canonical short URL (`https://your-domain/<slug>`), never the destination URL. Changing a Smartlink destination therefore leaves an existing printed QR code valid. Migration 0010 stores a default QR design and a `created` event for newly created admin and public short URLs. Admin exports record aggregate download events by format.

## Design options

Templates: Classic, Minimal, Business, Modern, Rounded, Brand style, High contrast and Print optimized. Customization includes foreground/background/corner colors, square/rounded/dot modules, corner pattern, quiet-zone modules and error-correction level. Color values must be six-digit hex and foreground/corner contrast must be at least 4.5:1 against the background.

An optional PNG/JPEG/WebP logo can be loaded locally in the browser. It is never uploaded or stored in the database. Logo placement is centered, capped at 12% of QR width and requires high error correction. The saved design stores the style and logo size, not the image file.

## Exports

- PNG and JPG: 512, 1,024, 2,048 or 4,096 pixels.
- SVG: vector output suitable for web and print.
- PDF: single-page print-ready PDF with a centered high-resolution QR.
- Bulk ZIP: up to 50 selected links, exported as SVG files; uncompressed archive content is limited to 10 MB.

PNG/JPG rasterization and PDF generation happen locally in the browser. No third-party QR service receives the URL or logo.

## Encoder limits and verification

The bundled byte-mode encoder supports QR versions 1–5. Maximum payload capacity is 106 UTF-8 bytes at low correction; capacity is lower at M/Q/H correction. If the payload is too long, use a shorter canonical domain or lower correction (unless a logo is used, in which case H is required). Do not claim QR scan success without a physical scan test. The source includes unit tests for matrix dimensions, correction levels, SVG safety/contrast, logo constraints, PNG/JPG/PDF export helpers and ZIP structure.

## Not in this Stage B checkpoint

Local QR image decoding, Wi-Fi/vCard/email/SMS/telephone QR payload forms, QR expiration, and QR-originated completed-visit attribution are not yet implemented. Public shortener QR downloads are client-side and are not yet included in the authenticated admin download-event counter.

## Stage D additions — QR expiration, attribution and utility codes

- QR design metadata now accepts an optional ISO-8601 `expiresAt` value in the existing `smartlink_qr_designs.design` JSON document. No new migration is required. Expiration is QR-specific: the `?qr=1` QR entry path displays an expired-code page, while the plain short URL remains usable if the Smartlink itself is active.
- Newly generated QR inventory URLs use the existing short URL with `?qr=1`. This marker is propagated through the existing three-second notice flow. QR-attributed completed visits are counted only after the browser collection succeeds or the three-second no-script fallback completes. Cancel does not create a completed QR event.
- The QR marker is a source label for aggregate analytics, not cryptographic proof that a camera physically scanned the image; a user can manually add the marker.
- QR Utilities generates Wi-Fi, vCard, email, SMS and telephone QR payloads locally. Wi-Fi QR images contain readable network credentials; share them only with trusted people.
- QR Reader uses the browser Barcode Detection API locally. Supported current Chromium-based browsers can decode an image without uploading it. Browsers without `BarcodeDetector` show a clear unsupported-browser message; a cross-browser decoder is not bundled.
- QR analytics distinguish creation, downloads and QR-marked completed visits. They do not claim that every short-URL visit originated from a QR scan.
- Public shortener QR download buttons post a same-origin, rate-limited aggregate download event. The endpoint stores only link ID, format and timestamp; it does not collect device intelligence.
