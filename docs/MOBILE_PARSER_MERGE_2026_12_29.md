# Parser patch merge and networking/target tooling candidate

## Merged #224

- All checks passed at reviewed head `7006c53028c37b2a5111f40e90739aae597339da`, including mobile/native typechecks, native reader/Ops, outcome regressions, terminal audit/build and Vercel preview. No reruns or bypasses.
- Merge commit `ab80b33b375ddc3f4a1cec7013dfc7d19784ef71`.
- The existing automatic web pipeline produced deployment `dpl_CdEQeRW8cY2cTCddfop9CiLyTPXz`, project `motivefx-ai-site`: READY at the exact merge commit with both `motivefxai.com` and `www.motivefxai.com` aliases.
- No mobile binary build/publication, device, signing or notification checks were triggered manually. The merged mobile lockfile's measured audit baseline is 0 critical/8 high/9 moderate (17), not a clean security audit.

## Networking and browser-target candidate (not released)

Reviewed existing patches were cherry-picked without conflict onto current main:

- #166, head `2e8f0f729f8fe551707d65981b9fc3e957dc9c6c`: root ws 7.5.11 → 7.5.16 and Expo's nested ws 8.21.0 → 8.23.4, retaining both major lines.
- #185, head `cbcc2915f43f889519fcf836392787987fdf167c`: Browserslist 4.28.5 → 4.29.6, baseline-browser-mapping 2.10.42 → 2.11.44 and compatible target-data packages caniuse-lite, electron-to-chromium, node-releases and update-browserslist-db.
- #179, head `6b975bf1348a857f52d8fbfa241bb0452a3b9828`: compression 1.8.1 → 1.8.2, including its existing-lock-compatible destroy dependency declaration and funding metadata.

Exactly nine lock entries differ from main. Root dependency declarations, SDK, notification packages, native source/build configuration and all previous fixes are preserved. No browser-target configuration or application feature was changed.

Validation:

- Isolated clean `npm ci --ignore-scripts --no-audit --no-fund` installed 483 packages successfully into ignored `test-results/mobile-network-tooling`; shared installed dependencies were not replaced.
- Mobile TypeScript check and isolated Expo CLI `--version` passed (56.1.19).
- Each ws major completed a normal loopback-only WebSocket echo and orderly close. HTTP compression produced gzip bytes that decompressed to the original body. No external endpoints, product alerts, devices or adversarial payloads were used.
- Browserslist resolved defaults, recent Chrome and baseline-wide-availability queries against its installed data.
- Semantic lock comparison confirmed only the nine intended entries changed and root dependencies/previous fixes remain identical.
- Registry audit changed from 0 critical/8 high/9 moderate (17) to 0 critical/5 high/8 moderate (13). ws, compression, Browserslist and baseline-browser-mapping targeted findings are absent. Other findings need separate compatibility review; this is not proof of app safety.

Ignored receipts: `test-results/mobile-network-ci.log`, `test-results/mobile-network-audit.json`, and `test-results/mobile-network-tooling.cjs`. Native builds, installed apps/devices and store acceptance were not verified. No new providers, paid services/runners, billing, subscriptions, entitlements, notification tests/configuration or customer-data changes.

The original #166/#185/#179 branches and PRs remain preserved; #186 overlaps the included baseline-browser-mapping target. They must not be independently merged blindly. This combined candidate awaits CI review and separate merge authorization.
