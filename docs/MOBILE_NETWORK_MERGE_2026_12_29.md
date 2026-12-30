# Networking tooling merge and build-tool patches

## Merged #225

- All checks passed at reviewed head `c8c96db44b5a0b8ef95996c6059fa351364fad57`, including mobile/native typechecks, native reader/Ops, outcome regressions, terminal audit/build and Vercel preview. No reruns or bypasses.
- Merge commit `d1aa05edf25c75fc102c7b752aa97223ca421066`.
- The existing automatic web pipeline produced deployment `dpl_3oiLuqxF9EK7Q6ah6NBZxgKbB1ss`, project `motivefx-ai-site`: READY at the exact merge commit with both `motivefxai.com` and `www.motivefxai.com` aliases.
- No mobile binary build/publication, device, signing or notification checks were triggered manually. The merged mobile lockfile's measured registry baseline is 0 critical/5 high/8 moderate (13), not a clean security audit.

## Build-tool candidate (not released)

Reviewed existing patches were cherry-picked without conflict onto current main:

- #167, head `d0a415c926aa418175b1188c2dd33ccb8f023282`: Terser 5.49.0 → 5.51.4.
- #172, head `f63288f9bdb7b1180b7fb91620a665358e083a74`: six nested semver copies 6.3.1 → 6.3.2 and the root copy 7.8.5 → 7.8.6, retaining both major lines.
- #223, head `83dbd9a37347444641912f24061e2b45ffe78865`: node-forge 1.4.0 → 1.6.0.

Exactly nine lock entries differ from main. Root dependency declarations, Expo/React Native, notification packages, native source/build/signing configuration and previous fixes are preserved. No keys or credentials were generated or changed.

Validation:

- Isolated clean `npm ci --ignore-scripts --no-audit --no-fund` installed 483 packages successfully into ignored `test-results/mobile-build-tool-patches`; shared installed dependencies were not replaced.
- Mobile TypeScript check and isolated Expo CLI `--version` passed (56.1.19).
- Terser minified a fixed, benign JavaScript function; executing its generated output returned the expected result, and the generated source map retained its original source name.
- All seven patched semver copies passed normal version/range compatibility checks.
- node-forge's ordinary ASN.1 sequence/string/integer encoding round trip passed. No keys, certificates or signatures were generated, and certificate signing/verification was not exercised.
- Semantic lock comparison confirmed only the nine intended entries changed and root dependencies/previous fixes remain identical.
- Registry audit changed from 0 critical/5 high/8 moderate (13) to 0 critical/4 high/6 moderate (10). Terser, semver and node-forge targeted findings are absent. Remaining findings need separate compatibility review; this is not proof of application safety.

Ignored receipts: `test-results/mobile-build-tool-ci.log`, `test-results/mobile-build-tool-audit.json`, and `test-results/mobile-build-tool-smoke.cjs`. Native builds, installed apps/devices and store acceptance were not verified. No new providers, paid services/runners, billing, subscriptions, entitlements, notification tests/configuration or customer-data changes.

Original #167/#172/#223 PRs and branches remain preserved; #168's older node-forge target overlaps and must not replace this newer candidate blindly. This combined candidate awaits CI review and separate merge authorization.
