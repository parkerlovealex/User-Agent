# Public Link Tools guide — 2.4.0 Stage B checkpoint

Available local-only public tools in this Stage B checkpoint: URL parameter parser, tracking-parameter cleaner, URL component encoder, UTM builder and best-effort User-Agent parser. URL expansion, redirect checker, broken-link checker, reputation checker, Open Graph inspection, SSL inspection and QR decoding are not implemented. QR encoding and file export are available separately in QR Studio and the public shortener result; this does not add server-side URL fetching. No server-side URL fetch is performed by the available tools. Stage A lifecycle changes do not add device-intelligence collection to the public utility pages.

## Local QR reader

The QR reader in QR Studio processes a selected image in browser memory with the browser Barcode Detection API. It does not upload the image. Current browser support varies; when the API is unavailable, the interface explains the limitation instead of sending the image to a remote decoder.
