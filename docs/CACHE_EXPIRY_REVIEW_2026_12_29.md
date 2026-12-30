# Portfolio merge and cache-expiry regression review

## Completed #99

All eight reported checks passed at `110882a4071182653332a4ae689758c6e597b45d`: terminal audit/build, mobile typecheck, native reader/Ops, outcome regressions, session/category regressions, Vercel preview and preview comment check. Merged as `11fd050dda748563b948a7520286c7d56dd39808`.

Automatic web deployment `dpl_9U8KDNX2uhCuZyjcyx7iNcmSV2Qn` is READY at the exact merge commit with both `motivefxai.com` and `www.motivefxai.com` aliases. No mobile binary was published, and no live holdings were modified for acceptance.

## Refreshed #100

Merged current main into the original test branch without conflicts. Reviewed overlapping #88 without merging or closing it. Its already-expired market case is preserved in the consolidated fixture alongside invalid dates, exact expiry boundaries and a still-open market.

The tests call the actual shared-feed entry point with mocked provider/cache boundaries and an injected clock. They verify memory reuse, failed refresh fallback, and retry cooldown all re-filter expired markets; returned collectedAt remains the original observation time; reused source data and prior returned views are preserved; and provider call counts do not grow during memory reuse or cooldown. Empty remaining markets are explicit once all cached markets expire.

`node --test tests/no-added-cost-intelligence.test.mjs` passes all 11 tests, including the existing 500-reader coalescing fixture, failed-collection cooldown and scheduled-refresh behavior. `git diff --check` passes.

The existing terminal-build job now runs this regression file after its existing dependency install. No new job, runner, dependency, provider or service is introduced. Existing notification/Watch Agent steps are unchanged and were not manually resumed. These are local simulated clock/provider/cache checks, not a live Next Data Cache or provider outage test.

Only tests, one step in the existing build job and this receipt differ from main. No runtime behavior, live customer data, billing, subscription or price changes. No extra costs. #100 awaits fresh CI and separate merge authorization. Older overlapping test branches remain preserved; major dependency compatibility and other backlog reviews remain separate.
