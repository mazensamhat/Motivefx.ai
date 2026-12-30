# Metro release and app-review tooling follow-up

## Completed #227

All eight reported checks passed at head `6f7a894c0157abc4b69aa7c597a8c658516d5fe3`, including the Vercel preview, mobile/native typechecks, native reader/Ops, outcome regressions and terminal audit/build. Merged as `14e37bf47def87fee0a38a4b7a1c395a8ab85bc9`.

Existing automatic web deployment `dpl_5JSeTiPMgJATK9t8Q7TntWo9mZZq` is READY at the exact merge commit, with both `motivefxai.com` and `www.motivefxai.com` aliases. No mobile binary was built or published. Notification tests were not manually resumed or changed; existing required CI ran normally.

## Refreshed existing #91

Merged current main into the existing Dependabot candidate without conflicts, preserving its original commits. The functional diff remains two app-review tooling files: Playwright and playwright-core 1.49.1 to 1.55.1, and the corresponding ^1.55.1 declaration. App source, SDK, mobile lockfile, native configuration, notification work, pricing and billing remain identical to main.

Validation:

- Clean isolated locked install with lifecycle scripts disabled; the tested lockfile is semantically identical to the PR lockfile.
- Registry audit of this isolated tooling package: one high finding before, zero after. This does not describe the mobile or repository-wide audit.
- Every existing JavaScript file in scripts/app-review-demo passes node --check.
- Candidate Playwright launches an already installed local Chromium binary headlessly, using the recorder's viewport, scale and video options. A temporary HTML fixture passes locator waits, form fill, button action and visible-result assertion. Screenshot output has a PNG signature, and closing the context produces a nonempty recorded video. All browser network requests are blocked; no production pages, credentials or user data are used.
- No browser downloads, paid services, new runners, native builds or store submissions were triggered.

Ignored local receipts: `test-results/app-review-playwright-ci.log`, `test-results/app-review-playwright-baseline-audit.json`, `test-results/app-review-playwright-audit.json`, `test-results/app-review-playwright-smoke.cjs`, `test-results/app-review-playwright-smoke.log`. Temporary video/screenshots are test artifacts, not an app-review submission.

The end-to-end production recorder, external ffmpeg conversion, real authentication and store review acceptance were not run or verified. Existing hard-coded paths and historical recorder assumptions are unchanged. This dependency update does not certify that workflow for current store submission. #91 awaits fresh CI/review and separate merge authorization; #227 approval does not merge it.

Remaining mobile findings (three high and three moderate) still need upstream Zod/glob compatibility work. Older overlapping dependency PRs and native/notification candidates are preserved. No billing changes or extra costs.
