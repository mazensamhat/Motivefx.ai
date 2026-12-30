# PostCSS merge and compatible parser patches

## Merged #190

- All checks passed at reviewed head `ba3959e982ad985e0d12014345a27caacb230f59`, including mobile/native typechecks, native reader/Ops, outcome regressions, terminal audit/build and Vercel preview. No reruns or bypasses.
- Merge commit `b8f5918fb7f259f53221794f3394bb551acb9dbb`.
- The existing automatic web pipeline produced deployment `dpl_BR3wqeq34GA8nRa1NqhDHdCU2Vof`, project `motivefx-ai-site`: READY at the exact merge commit with both `motivefxai.com` and `www.motivefxai.com` aliases.
- No mobile binary build/publication, device, signing or notification checks were triggered manually. The merged mobile lockfile has 0 critical/11 high/9 moderate registry findings, not a clean security audit.

## Combined parser candidate (not released)

The following reviewed, existing Dependabot patches were cherry-picked without conflict into `codex/mobile-parser-patches` on current main:

- #188, source head `1f0f55ac44b4bc0f9f905ddb45ead569ea347222`: root @xmldom/xmldom 0.8.13 → 0.8.15 and plist's nested copy 0.9.10 → 0.9.12.
- #189, source head `ea988d2b70696303c8171f668e598c21d1e6b152`: js-yaml 4.3.0 → 4.3.3.
- #184, source head `01c47e5ba837aa7625e2ed9ad136933391903de4`: brace-expansion 5.0.7 → 5.1.5.

The functional diff is exactly four lock entries; root dependency declarations, SDK, notification packages, and all previously merged fixes remain unchanged. Brace-expansion now requires Node 20 or >=22 rather than supporting Node 18. React Native already requires supported Node 20.19.4+, 22.13+ or 24.3+ ranges, so Node 18 was already outside this app's supported toolchain. Local validation used Node 24; CI uses its existing configuration.

Validation:

- Isolated clean `npm ci --ignore-scripts --no-audit --no-fund` installed 483 packages successfully into ignored `test-results/mobile-parser-patches`; shared installed dependencies were not replaced.
- Mobile TypeScript check and isolated Expo CLI `--version` passed (56.1.19).
- Normal YAML data round trip, Android-style XML manifest parse/serialize round trip, plist build/parse, brace Cartesian expansion and minimatch consumer checks passed. No adversarial payloads or vulnerability exploitation were used.
- Semantic lock comparison confirmed only the four intended entries changed and root dependencies are identical to main.
- Registry audit changed from 0 critical/11 high/9 moderate (20) to 0 critical/8 high/9 moderate (17). YAML, xmldom and brace-expansion targeted findings are absent. Other findings require separate compatibility review; this is not proof of application safety.

Ignored receipts: `test-results/mobile-parser-ci.log`, `test-results/mobile-parser-audit.json`, and `test-results/mobile-parser-tooling.cjs`. Native builds, installed apps/devices and store acceptance were not verified. No new providers, paid build services, billing, subscriptions, entitlement, notification test/configuration, or customer-data changes.

The original #188/#189/#184 PRs and branches remain untouched for review; they overlap this combined candidate and must not be independently merged blindly. The combined candidate awaits CI review and its own merge authorization.
