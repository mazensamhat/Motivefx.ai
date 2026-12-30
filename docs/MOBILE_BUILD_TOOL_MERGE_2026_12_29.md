# Build-tool merge and Expo config-tooling follow-up

## Merged #226

- All checks passed at reviewed head `a42840467bffafd4a299d794402321730bc7b4bc`, including mobile/native typechecks, native reader/Ops, outcome regressions, terminal audit/build and Vercel preview. No reruns or bypasses.
- Merge commit `b0c1d2f83a6abb2c4c08c9debae2580d270b665a`.
- The existing automatic web pipeline produced deployment `dpl_7h5qoDXamjB4i6uaNk2EkifUsqEP`, project `motivefx-ai-site`: READY at the exact merge commit with both `motivefxai.com` and `www.motivefxai.com` aliases.
- No mobile binary build/publication, device, signing or notification checks were triggered manually. The merged mobile lockfile's measured registry baseline is 0 critical/4 high/6 moderate (10), not a clean security audit.

## Refreshed existing #187 (not merged)

The original Dependabot branch at `47fc63d508f41ff78bc7f87d883484217119843d` was merged with current main without conflict. The functional diff is exactly three lock entries: @expo/config-plugins 56.0.12 → 56.0.17, xcode 3.0.1 → 4.0.0, and removal of root uuid 7.0.3. The nested XML patch from the older branch was already included in main and is not an additional change.

The config-plugin patch explicitly requires Xcode parser 4 and a newer compatible require-utils range; the existing resolved require-utils already satisfies it. Xcode 4 removes its UUID dependency and uses the existing current simple-plist range. Root dependencies, Expo SDK/React Native, notification packages, native source, signing/configuration files and prior fixes are unchanged. This includes a major parser update, not just a patch-number change.

Validation:

- Isolated clean `npm ci --ignore-scripts --no-audit --no-fund` installed 482 packages successfully into ignored `test-results/mobile-config-plugin-187`; shared installed dependencies were not replaced.
- Mobile TypeScript check and isolated Expo CLI `--version` passed (56.1.19).
- Baseline Xcode 3 and candidate Xcode 4 parsed and serialized the same temporary project fixture, preserving target identity. Candidate project-object identifier formatting passed.
- Pure Expo iOS name/product-name helpers worked with the candidate parser, and the Android package getter returned the fixture package. Only temporary data was modified; no real native project, permission, notification or signing settings were rewritten.
- Semantic lock comparison confirmed only the two updates and UUID removal differ from main, with root dependencies/previous fixes preserved.
- Registry audit changed from 0 critical/4 high/6 moderate (10) to 0 critical/4 high/3 moderate (7). Config-plugins, Xcode and UUID targeted findings are absent. This is not proof of native build/signing compatibility or app safety.

Ignored receipts: `test-results/mobile-config-plugin-ci.log`, `test-results/mobile-config-plugin-audit.json`, and `test-results/mobile-config-plugin-smoke.cjs`. The repository has no checked-in mobile/ios project available for a real-project parser comparison; temporary fixtures were used. Native project generation, native builds, installed devices, certificate signing and store acceptance were not verified.

Remaining findings need separate compatibility work: current Metro requires image-size 1.x while the available patched 2.x line is outside that requirement. The old #170 glob 13.0.7 candidate is still within the current advisory range, so it was not applied as a security fix. No forced SDK downgrade/upgrade or blanket audit fix was used.

No new providers, paid services/runners, billing, subscriptions, entitlements, notification tests/configuration or customer data changes. #187 awaits current CI review and separate merge authorization.
