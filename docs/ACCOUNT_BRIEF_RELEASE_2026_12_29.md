# Account-scoped brief release and mobile dependency backlog

## Released #222

- All checks passed at reviewed head `399c49feb19d4b16290f57dcbe38646ee0a37581`, including compiled home actions, contrast, and populated responsive layouts. No reruns or bypasses.
- Merge commit `e0096ddcda10a813cb8e5b28a07f04dbd4f70a95`.
- Vercel production deployment `dpl_3EhjU1SU8P8cV6V6yw8eW48ozA8y`, project `motivefx-ai-site`: READY at the exact merge commit, both `motivefxai.com` and `www.motivefxai.com` aliases assigned.
- Signed-in Chrome acceptance through `/terminal/#v2-since-away` passed for normal loading and sampled coverage: an unavailable prior comparison was not represented as zero movement. Account switching, legacy migration and sign-out cancellation remain verified in isolated React integration fixtures rather than by changing the production account.
- #221's previously blocked Portfolio acceptance also completed: the last successful timestamp remained visible with `Refreshing…`, then advanced after a successful explicit refresh. All 16 tracked items (14 asset holdings, one sports item, one prediction item) remained visible. No holdings or settings were modified. Out-of-order and failed responses remain controlled-fixture cases.

## Refreshed existing mobile PR #200 (not released)

The existing `codex/mobile-critical-transitives` branch was merged with current main without conflict. Its functional diff remains exactly two transitive lock entries: `cross-spawn` 7.0.6 → 7.1.2 and `shell-quote` 1.9.0 → 1.12.1, including registry URLs and integrity values. Root dependencies, Expo/React Native, notification packages, build configuration and native source remain unchanged. No old PRs, branches or customer data were removed.

Current registry audit of main's mobile lockfile: 25 findings (2 critical, 14 high, 9 moderate). The patched lockfile: 23 findings (0 critical, 14 high, 9 moderate). This addresses only the two critical findings; it is not a clean security audit or proof of app safety. Remaining high/moderate findings require separate compatibility review.

Validation on the refreshed branch:

- Isolated clean `npm ci --ignore-scripts --no-audit --no-fund` succeeded, installing 483 packages into ignored `test-results/mobile-critical-200-current`; shared installed dependencies were not replaced.
- Post-install lockfile audit confirmed critical findings 2 → 0 with the other counts unchanged.
- Existing mobile TypeScript check passed.
- Isolated Expo CLI `--version` succeeded (56.1.19).
- Isolated cross-spawn child-process argument and shell-quote literal round trips passed, including whitespace, apostrophe, Unicode and backslash arguments. No shell commands from user data were executed.
- Semantic lockfile comparison confirmed only the two intended package entries differ from main, with root dependency declarations identical.

Ignored local receipts: `test-results/mobile-audit-before.json`, `test-results/mobile-audit-after.json`, `test-results/mobile-critical-ci.log`, and `test-results/mobile-critical-tooling.cjs`.

This is a tooling lockfile change, not an Android/iOS binary release. Native builds, devices, store acceptance and notification checks were not run. No paid build runners/services, providers, billing, subscriptions, entitlements or notification configuration changed. #200 remains unmerged pending separate authorization and current CI review.
