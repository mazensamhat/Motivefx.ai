# Expo config merge and Metro follow-up

## Completed #187

All checks passed at reviewed head `a0f4abdef82e457e292fe32671c09691b784c01d`. Merged as `775f58c7a5e0f18bf8f0fd44cb10e5a7ce50f86c`.

The existing automatic web pipeline produced production deployment `dpl_DRXVHCGjbDhWrd3Zkih7m4nrXNWF`, confirmed READY at that exact merge with both `motivefxai.com` and `www.motivefxai.com` aliases. This does not publish the updated mobile dependencies to installed apps. No native binary was built or submitted.

## Proposed Metro compatibility patch

Update the existing Expo Metro wrapper 56.0.0 to 56.0.2 within its declared ~56.0.0 range. That wrapper explicitly pins Metro 0.84.5, replacing the 0.84.4 family. React Native's existing ^0.84.3 ranges accept the same patch. All Metro family packages and ob1 resolve to a single 0.84.5 copy. The upstream patch removes the image-size dependency; image-size 1.2.1 and orphan queue 6.0.2 are removed from the lockfile. No image-size major override is used.

Only sixteen package entries change and two disappear. Root package declarations and every other resolved entry are identical to main, including Expo SDK, React Native, Expo CLI, notification dependencies and prior fixes. No app source, native configuration or permissions change.

Validation:

- Clean isolated `npm ci --ignore-scripts --no-audit --no-fund` succeeds (480 packages).
- The mobile lockfile registry audit drops from 0 critical / 4 high / 3 moderate (7) to 0 critical / 3 high / 3 moderate (6); no image-size entry remains. This is not a clean repository-wide audit.
- Existing mobile TypeScript check passes; isolated Expo CLI loads as 56.1.19.
- The Expo wrapper and direct Metro import resolve to the same bundler. An ordinary two-module temporary fixture bundles and minifies for Android, emits a source map, and executes to the expected result (42).
- Metro's asset metadata path reads a temporary 1x1 PNG with correct dimensions and scale. The identical checks pass against baseline Metro 0.84.4 as well.
- Initial fixture attempts failed because the temporary root was omitted from watchFolders, then because the external fixture lacked the isolated node_modules resolver path. Both baseline and candidate showed the setup failure. Correcting the fixture configuration produced passing runs; no application configuration was altered.

Ignored local receipts: `test-results/mobile-metro-ci.log`, `test-results/mobile-metro-audit.json`, `test-results/mobile-metro-smoke.cjs`, `test-results/mobile-metro-smoke.log`, `test-results/mobile-metro-baseline-smoke.log`. Shared installed dependencies were not replaced.

Limits: the fixture exercises bundling/resolution/minification/source maps and PNG asset parsing, not the complete application/native build, signing, installed-device behavior or store acceptance. Notification tests remain untouched. No new paid providers, runners, services, billing or subscription changes.

Remaining findings require separate compatibility work. Expo CLI's current 56.x line still declares Zod 3; the patched Zod major is not forced underneath it. Config tooling still requires glob 13; the older #170 glob 13.0.7 proposal remains inside the advisory range and is not applied as a security fix. No blanket audit fix or SDK downgrade was used. This follow-up awaits CI/review and is not merged by the #187 authorization.
