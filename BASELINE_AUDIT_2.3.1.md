# Baseline audit — deployed 2.3.1 source

The attached archive named `CPA-Smartlink-Device-Intelligence-2.3.1-final.zip` was the source tree used for this 2.3.2 build.

- Actual file size: 385,562 bytes.
- Actual archive SHA-256: `6c440dd590629f3bb704ccaf62a149d8b7502bef07bb11801dcaf57e36433225`.
- Owner's message stated expected SHA-256: `a92812e92246d6b11ae11f2c63c5eb6bb7d4bb81830cfada7621c614944371df`.
- These two archive checksums do not match. The stated `a92812...` checksum is associated with the earlier deployed 2.3.0 final archive in the preceding release history, not the attached 2.3.1-named archive available in this workspace.
- The attached archive's internal `SHA256SUMS.txt` was checked successfully.
- `package.json` identifies version `2.3.1`.
- The archive contains the application source at ZIP root (no wrapper folder).
- Migrations `0001–0008` were compared against the 2.3.2 working tree and are byte-identical.

To avoid guessing or silently substituting another source, this build proceeds from the actual attached 2.3.1-named archive with its verified internal manifest. The external SHA discrepancy is disclosed for owner review.
