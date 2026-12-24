# Smartlink 3.1.1

Added missing useful collection fields found in Instagram in-app evidence:

- X-Requested-With in-app package header
- Bounded Accept, Accept-Encoding, Sec-Fetch-Dest/Mode/Site, Upgrade-Insecure-Requests headers
- navigator.pdfViewerEnabled
- Browser plugin count and names (bounded, no mimeTypes)
- Coarse CPU speed bucket 1-5 (no precise timing stored)

No WebRTC IP probing, no open-port scan, no DNS probing. Collection still only after the 3-second countdown completes. No database migration needed; fields store in existing JSON evidence columns.

- WebRTC ICE candidates (host/srflx, bounded 16) via Google STUN
- DNS resolver servers via bash.ws DNS leak check (CSP allowed only on shortlink notice pages)
